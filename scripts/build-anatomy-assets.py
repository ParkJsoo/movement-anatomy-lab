#!/usr/bin/env python3
"""Build the right-leg subset from the official BodyParts3D 4.0 archive.

Usage: python3 scripts/build-anatomy-assets.py --source-dir .local/asset-research
The source directory must contain the ZIP and both official IS-A mapping tables.
No download, anatomical repair, rigging, decimation, or inferred geometry occurs.
"""

import argparse
import csv
import hashlib
import json
import math
from pathlib import Path
import zipfile


ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = "isa_BP3D_4.0_obj_99.zip"
EXPECTED_ARCHIVE_HASH = "ac7d9ab0b3d75b4c75445f0f39e3782f309bbb321d2191f449773107ae504793"
BASE_URL = "https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/"
TABLES = ("isa_parts_list_e.txt", "isa_element_parts.txt")
EXPECTED_TABLE_HASHES = {
    "isa_parts_list_e.txt": "ab7796deedd49205e77f3609a1cb8c53e2bbee14ecb5c9a6ca05227469780513",
    "isa_element_parts.txt": "a3de74423f943b0d724ae8f59b3a817f87c423a544f8db98113b1980817cbeaf",
}
# FMA concept, source element, Korean label, kind, display layer.
SELECTION = [
    ("FMA24474", "FJ3365", "오른쪽 넙다리뼈(대퇴골)", "bone", "bones"),
    ("FMA24486", "FJ3381", "오른쪽 무릎뼈(슬개골)", "bone", "bones"),
    ("FMA24477", "FJ3387", "오른쪽 정강뼈(경골)", "bone", "bones"),
    ("FMA24480", "FJ3366", "오른쪽 종아리뼈(비골)", "bone", "bones"),
    ("FMA24482", "FJ3385", "오른쪽 목말뼈(거골)", "bone", "bones"),
    ("FMA24497", "FJ3360", "오른쪽 발꿈치뼈(종골)", "bone", "bones"),
    ("FMA24500", "FJ3308", "오른쪽 발배뼈(주상골)", "bone", "bones"),
    ("FMA24521", "FJ3377", "오른쪽 안쪽쐐기뼈", "bone", "bones"),
    ("FMA24523", "FJ3370", "오른쪽 중간쐐기뼈", "bone", "bones"),
    ("FMA24525", "FJ3373", "오른쪽 가쪽쐐기뼈", "bone", "bones"),
    ("FMA24528", "FJ3364", "오른쪽 입방뼈", "bone", "bones"),
    ("FMA24507", "FJ3351", "오른쪽 첫째 발허리뼈", "bone", "bones"),
    ("FMA24509", "FJ3353", "오른쪽 둘째 발허리뼈", "bone", "bones"),
    ("FMA24511", "FJ3355", "오른쪽 셋째 발허리뼈", "bone", "bones"),
    ("FMA24513", "FJ3357", "오른쪽 넷째 발허리뼈", "bone", "bones"),
    ("FMA24515", "FJ3359", "오른쪽 다섯째 발허리뼈", "bone", "bones"),
    ("FMA43253", "FJ3310", "오른쪽 엄지발가락 첫마디뼈", "bone", "bones"),
    ("FMA32634", "FJ3319", "오른쪽 둘째 발가락 첫마디뼈", "bone", "bones"),
    ("FMA32636", "FJ3320", "오른쪽 셋째 발가락 첫마디뼈", "bone", "bones"),
    ("FMA32638", "FJ3321", "오른쪽 넷째 발가락 첫마디뼈", "bone", "bones"),
    ("FMA32640", "FJ3324", "오른쪽 새끼발가락 첫마디뼈", "bone", "bones"),
    ("FMA32642", "FJ3300", "오른쪽 둘째 발가락 중간마디뼈", "bone", "bones"),
    ("FMA32644", "FJ3301", "오른쪽 셋째 발가락 중간마디뼈", "bone", "bones"),
    ("FMA32646", "FJ3302", "오른쪽 넷째 발가락 중간마디뼈", "bone", "bones"),
    ("FMA230986", "FJ3305", "오른쪽 새끼발가락 중간마디뼈", "bone", "bones"),
    ("FMA32650", "FJ3192", "오른쪽 엄지발가락 끝마디뼈", "bone", "bones"),
    ("FMA32652", "FJ3189", "오른쪽 둘째 발가락 끝마디뼈", "bone", "bones"),
    ("FMA32654", "FJ3190", "오른쪽 셋째 발가락 끝마디뼈", "bone", "bones"),
    ("FMA32656", "FJ3191", "오른쪽 넷째 발가락 끝마디뼈", "bone", "bones"),
    ("FMA32658", "FJ3195", "오른쪽 새끼발가락 끝마디뼈", "bone", "bones"),
    ("FMA45957", "FJ1397", "오른쪽 장딴지근(비복근) 안쪽갈래", "muscle", "superficial"),
    ("FMA45960", "FJ1394", "오른쪽 장딴지근(비복근) 가쪽갈래", "muscle", "superficial"),
    ("FMA22558", "FJ1437", "오른쪽 가자미근", "muscle", "deep"),
    ("FMA258847", "FJ1405", "오른쪽 발꿈치힘줄(아킬레스건)", "tendon", "tendons"),
]


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def parse_obj(text: str) -> dict:
    """Keep source triangle topology, coordinates, and winding exactly.

    Refuse non-triangle meshes instead of silently choosing a triangulation.
    OBJ normals are omitted; the renderer computes normals from geometry.
    """
    positions = []
    indices = []
    for line in text.splitlines():
        fields = line.split()
        if not fields or fields[0].startswith("#"):
            continue
        if fields[0] == "v":
            if len(fields) != 4:
                raise ValueError("Expected three source vertex coordinates")
            xyz = [float(value) for value in fields[1:]]
            if not all(math.isfinite(value) for value in xyz):
                raise ValueError("Non-finite vertex coordinate")
            positions.extend(xyz)
        elif fields[0] == "f":
            if len(fields) != 4:
                raise ValueError("Only source triangles are supported")
            face = []
            for value in fields[1:]:
                raw = int(value.split("/")[0])
                if raw == 0:
                    raise ValueError("OBJ indices cannot be zero")
                index = raw - 1 if raw > 0 else len(positions) // 3 + raw
                if index < 0 or index >= len(positions) // 3:
                    raise ValueError("Face index outside vertex array")
                face.append(index)
            if len(set(face)) != 3:
                raise ValueError("Repeated vertex in triangle")
            indices.extend(face)
    if not positions or not indices:
        raise ValueError("Mesh has no vertices or triangles")
    return {"positions": positions, "indices": indices}


def encode_json(value: object, pretty: bool = False) -> bytes:
    return (json.dumps(value, ensure_ascii=False, allow_nan=False,
                       indent=2 if pretty else None,
                       separators=None if pretty else (",", ":")) + "\n").encode()


def build(source_dir: Path, output_dir: Path) -> dict:
    for name, expected in EXPECTED_TABLE_HASHES.items():
        if sha256((source_dir / name).read_bytes()) != expected:
            raise ValueError(f"Source table differs from the pinned asset version: {name}")
    with (source_dir / TABLES[0]).open() as handle:
        names = {row["concept id"]: row for row in csv.DictReader(handle, delimiter="\t")}
    components = {}
    with (source_dir / TABLES[1]).open() as handle:
        for row in csv.reader(handle, delimiter="\t"):
            if len(row) == 3:
                components.setdefault(row[0], []).append(row[2])
    archive_bytes = (source_dir / ARCHIVE).read_bytes()
    source_hash = sha256(archive_bytes)
    if source_hash != EXPECTED_ARCHIVE_HASH:
        raise ValueError("Source archive differs from the pinned asset version")
    structures = []
    outputs = {}
    with zipfile.ZipFile(source_dir / ARCHIVE) as archive:
        for concept, element, korean, kind, layer in SELECTION:
            if components.get(concept) != [element]:
                raise ValueError(f"Source mapping changed: {concept} -> {components.get(concept)}")
            matching = [name for name in archive.namelist() if Path(name).name == element + ".obj"]
            if len(matching) != 1:
                raise ValueError(f"Expected exactly one OBJ for {element}")
            raw = archive.read(matching[0])
            source_text = raw.decode("utf-8")
            expected_headers = [f"# File ID : {element}", f"# Concept ID : {concept}",
                                "# Compatibility version : 4.0"]
            if not all(header in source_text.splitlines() for header in expected_headers):
                raise ValueError(f"OBJ header does not match source mapping: {element}")
            if "# Bounds(mm):" not in source_text:
                raise ValueError(f"OBJ has no millimeter unit declaration: {element}")
            mesh = parse_obj(source_text)
            data = encode_json(mesh)
            path = f"meshes/{element}.json"
            outputs[path] = data
            coordinates = mesh["positions"]
            structures.append({
                "id": element, "conceptId": concept,
                "representationId": names[concept]["representation id"],
                "name": {"ko": korean, "en": names[concept]["en"]},
                "side": "right", "kind": kind, "layer": layer,
                "mesh": path, "sourceFile": matching[0],
                "sourceSha256": sha256(raw), "sha256": sha256(data),
                "bounds": [[min(coordinates[axis::3]) for axis in range(3)],
                           [max(coordinates[axis::3]) for axis in range(3)]],
                "vertexCount": len(coordinates) // 3,
                "triangleCount": len(mesh["indices"]) // 3,
                "reviewStatus": "source-mapped; anatomical and motion review pending",
            })
    manifest = {
        "schemaVersion": 1, "assetVersion": "bp3d-4.0-right-leg-v1",
        "source": {
            "url": BASE_URL + ARCHIVE, "archive": ARCHIVE,
            "sha256": source_hash, "release": "BodyParts3D 4.0 (2013)",
            "retrievedOn": "2026-12-11",
            "license": "CC-BY-4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
            "licenseEvidenceUrl": "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html",
            "licenseNoticeUrl": "https://dbarchive.biosciencedbc.jp/update_histories/181",
            "credit": "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International",
            "mappingTables": [{"file": name, "url": BASE_URL + name,
                               "sha256": sha256((source_dir / name).read_bytes())} for name in TABLES],
        },
        "coordinates": {
            "units": "mm", "unitEvidence": "Bounds(mm) declaration in every selected source OBJ header",
            "upAxis": "Z", "transform": "identity",
            "orientationBasis": "Source mesh extents and named right-leg structures; no coordinate normalization",
        },
        "conversion": {
            "version": "obj-triangles-json-v1", "script": "scripts/build-anatomy-assets.py",
            "changes": ["Selected 34 right-leg source structures", "Encoded vertex positions and triangle indices as JSON",
                        "Omitted source normals; viewer recomputes normals", "No coordinate, topology, or winding changes"],
        },
        "limitations": [
            "Static source geometry only: no source rig, skin weights, joint axes, or animation.",
            "Source geometry is already the provider's 99% polygon-reduced release; detail cannot be recovered by conversion.",
            "No cartilage, skin, plantar soft tissue, ligaments, or full-body support model in this subset.",
            "Structure mapping and file integrity do not establish anatomical or movement accuracy.",
            "Right leg is a reference anatomy, not an individual patient model or a muscle activation measurement.",
        ],
        "structures": structures,
    }
    # Validate all source files before writing any output.
    for path, data in outputs.items():
        destination = output_dir / path
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(data)
    output_dir.mkdir(parents=True, exist_ok=True)
    (output_dir / "manifest.json").write_bytes(encode_json(manifest, pretty=True))
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, default=ROOT / "apps/web/public/anatomy")
    args = parser.parse_args()
    result = build(args.source_dir, args.output_dir)
    print(json.dumps({"structures": len(result["structures"]),
                      "triangles": sum(part["triangleCount"] for part in result["structures"]),
                      "archiveSha256": result["source"]["sha256"]}, indent=2))
