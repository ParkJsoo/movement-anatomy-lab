"""Integrity and provenance checks for the redistributable anatomy subset."""

import importlib.util
import json
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("anatomy_builder", ROOT / "scripts/build-anatomy-assets.py")
builder = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(builder)


@pytest.mark.parametrize("face", ["f 0 2 3", "f 1 2 4", "f -4 -2 -1", "f 1 1 3", "f 1 2 3 1"])
def test_refuses_invalid_or_non_triangle_source_faces(face):
    with pytest.raises(ValueError):
        builder.parse_obj("v 0 0 0\nv 1 0 0\nv 0 1 0\n" + face)


@pytest.mark.parametrize("coordinate", ["nan", "inf", "-inf"])
def test_refuses_nonfinite_coordinates(coordinate):
    with pytest.raises(ValueError):
        builder.parse_obj(f"v {coordinate} 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3")


def test_preserves_coordinates_winding_and_negative_indices():
    mesh = builder.parse_obj("v -2.5 0 10\nv 1 0 10\nv 0 1 10\nf -1/3/3 -2/2/2 -3/1/1")
    assert mesh == {"positions": [-2.5, 0, 10, 1, 0, 10, 0, 1, 10], "indices": [2, 1, 0]}


def test_changed_source_table_cannot_reuse_asset_version(tmp_path):
    source = tmp_path / "source"
    source.mkdir()
    (source / "isa_parts_list_e.txt").write_text("changed upstream mapping")
    output = tmp_path / "output"
    with pytest.raises(ValueError, match="pinned asset version"):
        builder.build(source, output)
    assert not output.exists()


def test_shipped_meshes_match_manifest_and_required_structures():
    folder = ROOT / "apps/web/public/anatomy"
    manifest = json.loads((folder / "manifest.json").read_text())
    structures = manifest["structures"]
    assert {part["id"] for part in structures} == {row[1] for row in builder.SELECTION}
    assert len(structures) == len({part["id"] for part in structures}) == 34
    assert manifest["source"]["license"] == "CC-BY-4.0"
    assert manifest["source"]["sha256"] == builder.EXPECTED_ARCHIVE_HASH
    assert {table["file"]: table["sha256"] for table in manifest["source"]["mappingTables"]} == builder.EXPECTED_TABLE_HASHES
    assert manifest["coordinates"]["transform"] == "identity"
    for part in structures:
        data = (folder / part["mesh"]).read_bytes()
        assert builder.sha256(data) == part["sha256"]
        mesh = json.loads(data)
        positions, indices = mesh["positions"], mesh["indices"]
        assert len(positions) == part["vertexCount"] * 3
        assert len(indices) == part["triangleCount"] * 3
        assert min(indices) >= 0 and max(indices) < part["vertexCount"]
        assert [[min(positions[axis::3]) for axis in range(3)],
                [max(positions[axis::3]) for axis in range(3)]] == part["bounds"]
        assert part["side"] == "right"
        assert len(part["sourceSha256"]) == 64
