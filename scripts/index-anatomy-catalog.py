"""Add optional, per-clip atlas links to an existing local motion catalog."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import struct


ATLAS = Path(__file__).resolve().parents[1] / "apps/web/public/anatomy/body.glb"
LAYERS = {"disc": {"discs"}, "bone": {"bones"}, "muscle": {"superficial", "deep"}}
# The viewer groups tendons and retinacula under "band". Only the
# Achilles tendon has a matching layer in the current movement format.
BAND_LAYERS = {"FJ1405": {"tendons"}, "FJ1405M": {"tendons"}}
# Same anatomical structure, different surface source. The adjacent tendon and
# ligament are distinct meshes and must not be collapsed into rectus femoris.
ALTERNATES = json.loads((ATLAS.parents[2] / "src/anatomy/atlasAliases.json").read_bytes())
# Only strip verified legacy names. Parentheses can also mean "partial".
LEGACY = {
    "FJ1487": "상완요골근",
    "FJ1422": "장골근", "FJ1436": "반건양근", "FJ1395": "대퇴이두근 장두",
    "UM_vastusLateralis": "외측광근", "UM_vastusMedialis": "내측광근", "UM_vastusIntermedius": "중간광근",
    "FJ1419": "중둔근", "FJ1419M": "중둔근",
    "FJ1418": "대둔근", "FJ1418M": "대둔근",
    "FJ3365": "대퇴골", "FJ3381": "슬개골", "FJ3387": "경골", "FJ3366": "비골",
    "FJ3384": "견갑골", "FJ3362": "쇄골", "FJ3368": "상완골", "FJ3391": "척골",
    "FJ3349": "요골", "FJ3383": "주상골", "FJ3374": "월상골", "FJ3382": "두상골",
    "FJ3361": "유두골", "FJ1486": "상완근", "FJ3393": "천골",
}


def read_atlas(path=ATLAS):
    with path.open("rb") as stream:
        magic, version, size, length, kind = struct.unpack("<4sIII4s", stream.read(20))
        if (magic, version, size, kind) != (b"glTF", 2, path.stat().st_size, b"JSON") or length > size - 20:
            raise ValueError("Invalid body atlas")
        nodes = json.loads(stream.read(length))["nodes"]
    atlas = {n["name"]: n["extras"] for n in nodes}
    if not atlas or len(nodes) != len(atlas):
        raise ValueError("Missing or duplicate atlas surface")
    return atlas


def verified_json(root, relative, digest):
    if not re.fullmatch(r"[\w.-]+(?:/[\w.-]+)*", relative) or set(relative.split("/")) & {".", ".."}:
        raise ValueError("Expected a relative file path inside the catalog directory")
    path = (root / relative).resolve(strict=True)
    if not path.is_relative_to(root):
        raise ValueError("File outside the catalog directory")
    data = path.read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f"Hash mismatch for {relative}")
    return json.loads(data)


def match(rows, atlas):
    links = {}
    ids = set()
    if not isinstance(rows, list) or not rows:
        raise ValueError("Empty topology")
    for row in rows:
        key = row["id"]
        if not isinstance(key, str) or not key.strip() or key in ids:
            raise ValueError("Missing or duplicate motion surface")
        ids.add(key)
        target = ALTERNATES.get(key, key)
        if target not in atlas:
            continue
        surface = atlas[target]
        label = row["name"]
        if key == "FJ1405":
            label = label.replace("발꿈치힘줄(아킬레스건)", "아킬레스건")
        if key in {"FJ1397", "FJ1394"}:
            label = label.replace("장딴지근(비복근)", "장딴지근")
        level = re.fullmatch(r"제(\d+)(등뼈|허리뼈) ([TL])(\d+)", label)
        if level and level[1] == level[4] and level[3] == {"등뼈": "T", "허리뼈": "L"}[level[2]]:
            label = level[2] + level[1]
        prefix = {"right": "오른쪽 ", "left": "왼쪽 ", "": ""}[surface["side"]]
        expected = prefix + surface["label"]
        if key in LEGACY:
            label = label.removesuffix(f"({LEGACY[key]})")
        layers = BAND_LAYERS.get(target, set()) if surface["layer"] == "band" else LAYERS[surface["layer"]]
        if (target in links or label != expected
                or row["sourceLayer"] not in layers):
            raise ValueError(f"Ambiguous or inconsistent atlas match for {key}")
        links[target] = key
    return links


def index_catalog(source, output):
    source = source.resolve(strict=True)
    root = source.parent
    if output.parent.resolve(strict=True) != root:
        raise ValueError("Keep the indexed catalog beside the original")
    catalog = json.loads(source.read_bytes())
    if catalog["version"] != 1 or not catalog["studies"]:
        raise ValueError("Unsupported catalog")
    atlas = read_atlas()
    extra = read_atlas(ATLAS.with_name("body-extra.glb"))
    if atlas.keys() & extra.keys():
        raise ValueError("Duplicate surface in atlas supplement")
    atlas.update(extra)
    cache = {}
    for study in catalog["studies"]:
        if len(study["clips"]) != 2:
            raise ValueError("Expected two conditions per exercise")
        for clip in study["clips"]:
            digest = clip["manifestSha256"]
            manifest = verified_json(root, clip["manifest"], digest)
            version = clip.get("identity")
            if (not isinstance(version, dict) or version != manifest.get("identity") or
                    not all(isinstance(version.get(k), str) and version[k].strip()
                            for k in ("clip", "asset", "explanation"))):
                raise ValueError("Clip identity mismatch")
            mesh = str(Path(clip["manifest"]).with_name("mesh.json"))
            mesh_hash = manifest["files"]["mesh.json"]["sha256"]
            rows = verified_json(root, mesh, mesh_hash)
            if mesh_hash not in cache:
                cache[mesh_hash] = match(rows, atlas)
            clip["atlasIndex"] = {"manifestSha256": digest, "links": cache[mesh_hash]}
    encoded = json.dumps(catalog, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    with output.open("xb") as stream:
        stream.write(encoded + b"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    index_catalog(args.source, args.output)
