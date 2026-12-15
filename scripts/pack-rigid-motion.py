"""Repack a local Float32 motion catalog, keeping prior editions available."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
import tempfile

FLOAT_LAYOUT = "structure order of mesh.json, then frame, vertex, XYZ; Float32 little-endian"
RIGID_LAYOUT = "mesh.json order; bones: base XYZ, then frame XYZW quaternion and XYZ translation; others: frame, vertex, XYZ; Float32 little-endian"
MAX_ERROR_MM = 0.001
MIB = 1024 * 1024
CATALOG_NAME = re.compile(r"[a-zA-Z0-9_-]+\.json")


def digest(data):
    return sha256(data).hexdigest()


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, sort_keys=True,
                      separators=(",", ":")).encode()


def verified(root, name, expected, limit, size=None):
    if not re.fullmatch(r"[\w.-]+(?:/[\w.-]+)*", name) or {".", ".."} & set(name.split("/")):
        raise ValueError("Expected a relative catalog path")
    path = (root / name).resolve(strict=True)
    if not path.is_relative_to(root) or not path.is_file() or not 0 < path.stat().st_size <= limit:
        raise ValueError(f"Invalid path or size: {name}")
    data = path.read_bytes()
    if (size is not None and len(data) != size) or digest(data) != expected:
        raise ValueError(f"File verification failed: {name}")
    return data


def bone_track(frames):
    """Fit proper rotations to all vertices. Check the serialized precision."""
    import numpy as np
    from scipy.spatial.transform import Rotation

    base = frames[0].astype(float)
    origin = base.mean(axis=0)
    centered = base - origin
    poses = np.empty((len(frames), 7), dtype="<f4")
    worst = 0.0
    # Limit temporary Float64 copies even for a single very large surface.
    step = max(1, 250_000 // len(base))
    for start in range(0, len(frames), step):
        xyz = frames[start:start + step].astype(float)
        center = xyz.mean(axis=1, keepdims=True)
        u, _, vt = np.linalg.svd((xyz - center).transpose(0, 2, 1) @ centered)
        u[:, :, -1] *= np.sign(np.linalg.det(u @ vt))[:, None]
        rotation = u @ vt
        out = poses[start:start + len(xyz)]
        out[:, :4] = Rotation.from_matrix(rotation).as_quat(canonical=True)
        out[:, 4:] = center[:, 0] - rotation @ origin
        out[(xyz == base).all(axis=(1, 2))] = [0, 0, 0, 1, 0, 0, 0]
        restored = base @ Rotation.from_quat(out[:, :4]).as_matrix().transpose(0, 2, 1)
        restored += out[:, None, 4:]
        if not (np.abs(restored) <= 32768).all():
            raise ValueError("Reconstructed bone outside coordinate range")
        error = np.linalg.norm(restored.astype("<f4") - xyz, axis=2).max()
        if not error <= MAX_ERROR_MM:
            raise ValueError(f"Non-rigid bone or precision loss: {error:g} mm")
        worst = max(worst, float(error))
    return frames[0].tobytes() + poses.tobytes(), worst


def pack_samples(mesh, data, frames):
    import numpy as np

    if type(frames) is not int or frames < 2 or not mesh:
        raise ValueError("Invalid frame count or topology")
    result = bytearray()
    seen = set()
    offset = 0
    worst = 0.0
    for row in mesh:
        n = row["count"]
        if (type(n) is not int or n < 3 or row["id"] in seen or not row["idx"]
                or len(row["idx"]) % 3 or not all(type(i) is int and 0 <= i < n for i in row["idx"])):
            raise ValueError("Invalid surface")
        seen.add(row["id"])
        end = offset + frames * n * 12
        if end > len(data):
            raise ValueError("Truncated motion data")
        block = memoryview(data)[offset:end]
        points = np.frombuffer(block, dtype="<f4").reshape(frames, n, 3)
        if not (np.abs(points) <= 32768).all():
            raise ValueError("Invalid source coordinates")
        if row["sourceLayer"] == "bones":
            packed, error = bone_track(points)
            result.extend(packed)
            worst = max(worst, error)
        else:
            result.extend(block)
        offset = end
    if offset != len(data) or len(result) >= len(data):
        raise ValueError("Unexpected sample length or no size reduction")
    return result, worst


def pack_clip(root, folder, source):
    old = source["manifestSha256"]
    name = source["manifest"]
    manifest = json.loads(verified(root, name, old, 1024 * 1024))
    if (manifest["schemaVersion"] != 2 or manifest["layout"] != FLOAT_LAYOUT
            or manifest["coordinateScale"] != 1 or manifest["identity"] != source["identity"]):
        raise ValueError("Expected matching version 2 Float32 clip")
    files = manifest["files"]
    if not {"mesh.json", "motion.bin"} <= files.keys():
        raise ValueError("Missing motion files")
    folder.mkdir()
    for file, info in files.items():
        if file not in ("mesh.json", "motion.bin") and not re.fullmatch(r"phase-[0-9]+\.jpg", file):
            raise ValueError("Unexpected motion file")
        limit = {"mesh.json": 96, "motion.bin": 112}.get(file, 2)
        if type(info["bytes"]) is not int or not 0 < info["bytes"] <= limit * MIB:
            raise ValueError(f"Invalid size: {file}")
        data = verified(root, str(Path(name).with_name(file)), info["sha256"], limit * MIB, info["bytes"])
        if file == "motion.bin":
            samples = data
        else:
            (folder / file).write_bytes(data)
    mesh = json.loads((folder / "mesh.json").read_bytes())
    packed, error = pack_samples(mesh, samples, manifest["frameCount"])
    (folder / "motion.bin").write_bytes(packed)
    files["motion.bin"] = {"sha256": digest(packed), "bytes": len(packed)}
    manifest.update(schemaVersion=3, layout=RIGID_LAYOUT, sourceManifestSha256=old)
    payload = encode(manifest)
    (folder / "motion-manifest.json").write_bytes(payload)
    new = digest(payload)
    if "atlasIndex" in source:
        index = source["atlasIndex"]
        if index["manifestSha256"] != old:
            raise ValueError("Stale atlas index")
        index["manifestSha256"] = new
    source.update(manifest=f"{folder.parent.name}/{folder.name}/motion-manifest.json", manifestSha256=new)
    print(f"{name} {len(samples)} -> {len(packed)} bytes, max error {error:.9g} mm", flush=True)


def pack_catalog(source, output):
    source = source.resolve(strict=True)
    root = source.parent
    folder = root / (output.stem + "-clips")
    if (not CATALOG_NAME.fullmatch(output.name) or output.parent.resolve(strict=True) != root
            or output.exists() or output.is_symlink() or folder.exists()):
        raise ValueError("Choose a new catalog name beside the original")
    payload = source.read_bytes()
    catalog = json.loads(payload)
    if catalog["version"] != 1 or not catalog["studies"]:
        raise ValueError("Expected a version 1 catalog with exercises")
    archives = [{"catalog": source.name, "sha256": digest(payload)}, *catalog.get("archives", [])]
    names = {output.name}
    hashes = set()
    for item in archives:
        name, key = item["catalog"], item["sha256"]
        if (len(archives) > 10 or not CATALOG_NAME.fullmatch(name)
                or not re.fullmatch("[0-9a-f]{64}", key) or name in names or key in hashes):
            raise ValueError("Invalid, duplicate or excessive archive entries")
        names.add(name)
        hashes.add(key)
    catalog["archives"] = archives
    # Publish the catalog only after every pack passes verification.
    folder.mkdir()
    try:
        for i, study in enumerate(catalog["studies"]):
            if len(study["clips"]) != 2:
                raise ValueError("Expected two conditions")
            for j, clip in enumerate(study["clips"]):
                pack_clip(root, folder / f"{i}-{j}", clip)
            for attribution in study["attributions"]:
                attribution["changes"] += " 뼈의 프레임별 위치를 기준 형상과 회전·이동으로 변환했습니다."
        with tempfile.TemporaryDirectory(dir=root) as tmp:
            ready = Path(tmp) / "catalog.json"
            ready.write_bytes(encode(catalog))
            output.hardlink_to(ready)
    except BaseException:
        shutil.rmtree(folder)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    pack_catalog(args.source, args.output)
