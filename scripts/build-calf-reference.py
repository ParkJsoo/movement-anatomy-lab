"""Extract only the two reviewed heel-raise starting surfaces, without motion data."""

import argparse
import base64
import hashlib
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "apps/web"
# Order is semantic. Both clips have the same asset ID and different knee postures.
SOURCES = {
    "standing": "95667e2ea082d3661083adac68597e80ca9c952d6d944e968736663756acee1e",
    "seated": "0a22d40c447e170d0b1638a85696eec8e66b9c5f8ca9a63ad48b99a0086585e1",
}


def checked(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected edition of {path.name}")
    return data


def extract(folder, digest):
    manifest = json.loads(checked(folder / "manifest.json", digest))
    files = manifest["files"]
    parts = json.loads(checked(folder / "mesh.json", files["mesh.json"]["sha256"]))
    motion = checked(folder / "motion.bin", files["motion.bin"]["sha256"])
    frames = manifest["frameCount"]
    if manifest["schemaVersion"] != 2 or manifest["coordinateScale"] != 1 or frames != 121:
        raise ValueError("Expected the reviewed Float32 motion format")
    first, offset = [], 0
    for part in parts:
        length = part["count"] * 12
        first.append(motion[offset:offset + length])
        offset += frames * length
    if offset != len(motion):
        raise ValueError("Unexpected motion length")
    return manifest, parts, first


def build(folders):
    metadata = checked(ROOT / "public/anatomy/manifest.json",
                       "574baedfc7bbffbd1d914b9a33e7cdf995dc8207d20f98edd02b97acc188ec64")
    raw = json.loads(metadata)
    info = {"frame": 0, "source": raw["assetVersion"], "poses": {}, "parts": []}
    info["manifestIntegrity"] = "sha256-" + base64.b64encode(hashlib.sha256(metadata).digest()).decode()
    frames = []
    for (pose, digest), folder in zip(SOURCES.items(), folders, strict=True):
        manifest, parts, first = extract(folder, digest)
        if frames and parts != previous:
            raise ValueError("Mismatched topology")
        previous = parts
        frames.append(first)
        info["poses"][pose] = {"manifestSha256": digest, "identity": manifest["identity"]}

    packed = bytearray()
    for orig, part, standing, seated in zip(raw["structures"], parts, *frames, strict=True):
        if orig["id"] != part["id"] or orig["layer"] != part["sourceLayer"]:
            raise ValueError("Mismatched structure or layer")
        idx = part["idx"]
        info["parts"].append([part["id"], part["count"], len(idx)])
        packed.extend(standing)
        packed.extend(seated)
        packed.extend(struct.pack(f"<{len(idx)}H", *idx))
    info["integrity"] = "sha256-" + base64.b64encode(hashlib.sha256(packed).digest()).decode()
    info["bytes"] = len(packed)
    (ROOT / "public/anatomy/calf-start.bin").write_bytes(packed)
    (ROOT / "src/anatomy/calfReference.json").write_text(json.dumps(info, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for pose in SOURCES:
        parser.add_argument(pose, type=Path)
    args = parser.parse_args()
    build([args.standing, args.seated])
