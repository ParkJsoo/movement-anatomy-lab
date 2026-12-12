"""Atlas membership must follow the verified surface, not just the region."""
from hashlib import sha256
import json
from pathlib import Path
import runpy

import pytest


index = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/index-anatomy-catalog.py"))
atlas = index["read_atlas"]()
wrist = {"id": "FJ1489", "name": "오른쪽 짧은노쪽손목폄근", "sourceLayer": "superficial"}
leg = {"id": "UM_rectus", "name": "오른쪽 넙다리곧은근", "sourceLayer": "superficial"}


def packet(root, rows):
    mesh = json.dumps(rows).encode()
    (root / "mesh.json").write_bytes(mesh)
    identity = {"clip": root.name, "asset": "demo", "explanation": "one"}
    data = json.dumps({"identity": identity, "files": {"mesh.json": {"sha256": sha256(mesh).hexdigest()}}}).encode()
    (root / "manifest.json").write_bytes(data)
    return {"identity": identity, "manifest": f"{root.name}/manifest.json", "manifestSha256": sha256(data).hexdigest()}


@pytest.fixture
def catalog(tmp_path):
    a, b = tmp_path / "a", tmp_path / "b"
    a.mkdir()
    b.mkdir()
    clips = [packet(a, [wrist]), packet(b, [leg, {"id": "UM_ligament"}])]
    path = tmp_path / "original.json"
    path.write_text(json.dumps({"version": 1, "studies": [{"clips": clips}]}))
    return path, tmp_path / "indexed.json"


def test_condition_specific_links_and_original_preserved(catalog):
    path, output = catalog
    raw = path.read_bytes()
    index["index_catalog"](path, output)
    clips = json.loads(output.read_bytes())["studies"][0]["clips"]
    assert clips[0]["atlasIndex"] == {"manifestSha256": clips[0]["manifestSha256"], "links": {"FJ1489": "FJ1489"}}
    assert clips[1]["atlasIndex"]["links"] == {"FJ1433": "UM_rectus"}
    assert path.read_bytes() == raw
    with pytest.raises(FileExistsError):
        index["index_catalog"](path, output)


@pytest.mark.parametrize("rows", [
    [{"id": "FJ1405", "name": "오른쪽 아킬레스건", "sourceLayer": "ligaments"}],
    [{"id": "FJ1405M", "name": "왼쪽 아킬레스건", "sourceLayer": "ligaments"}],
    [wrist, wrist], [wrist | {"name": "왼쪽 짧은노쪽손목폄근"}],
    [leg, leg | {"id": "FJ1433"}], [wrist | {"sourceLayer": "bones"}],
    [wrist | {"name": wrist["name"] + "(일부)"}],
    [{"id": "FJ3168", "name": "제5허리뼈 T5", "sourceLayer": "bones"}],
])
def test_reject_ambiguous_side_part_layer_or_level(rows):
    with pytest.raises(ValueError):
        index["match"](rows, atlas)


@pytest.mark.parametrize("filename", ["manifest.json", "mesh.json"])
def test_tampered_packet_does_not_write_output(catalog, filename):
    path, output = catalog
    (path.parent / "b" / filename).write_bytes(b"{}")
    with pytest.raises(ValueError, match="Hash"):
        index["index_catalog"](path, output)
    assert not output.exists()


@pytest.mark.parametrize("name", ["../secret", "https://example.org/a", "/secret", "outside"])
def test_path_escape_is_refused(tmp_path, name):
    (tmp_path / "outside").symlink_to(tmp_path.parent, target_is_directory=True)
    with pytest.raises(ValueError):
        index["verified_json"](tmp_path.resolve(), name, "")


@pytest.mark.parametrize("bad", [None, {}, {"clip": "a", "asset": "b", "explanation": " "}])
def test_invalid_identity_on_both_sides(catalog, bad):
    path, output = catalog
    source = json.loads(path.read_bytes())
    manifest = path.parent / "a" / "manifest.json"
    manifest.write_text(json.dumps(json.loads(manifest.read_bytes()) | {"identity": bad}))
    source["studies"][0]["clips"][0].update(identity=bad, manifestSha256=sha256(manifest.read_bytes()).hexdigest())
    path.write_text(json.dumps(source))
    with pytest.raises(ValueError, match="identity"):
        index["index_catalog"](path, output)
    assert not output.exists()


def test_encoding_failure_leaves_destination_available(catalog):
    path, output = catalog
    path.write_text(json.dumps(json.loads(path.read_bytes()) | {"invalid": float("nan")}))
    with pytest.raises(ValueError):
        index["index_catalog"](path, output)
    assert not output.exists()


def test_gluteus_alias_keeps_side():
    rows = [{"id": "FJ1418", "name": "오른쪽 큰볼기근(대둔근)", "sourceLayer": "superficial"}]
    assert index["match"](rows, atlas) == {"FJ1418": "FJ1418"}
    with pytest.raises(ValueError):
        index["match"]([rows[0] | {"id": "FJ1418M"}], atlas)


def test_extra_surfaces_match_only_the_same_side_and_disc_level(catalog):
    path, output = catalog
    data = json.loads(path.read_bytes())
    hip = {"id": "FJ1419", "name": "오른쪽 중간볼기근(중둔근)", "sourceLayer": "superficial"}
    disc = {"id": "FJ3216", "name": "척추사이원반 L4–L5", "sourceLayer": "discs"}
    data["studies"][0]["clips"][0] = packet(path.parent / "a", [hip, disc])
    path.write_text(json.dumps(data))
    index["index_catalog"](path, output)
    clip = json.loads(output.read_bytes())["studies"][0]["clips"][0]
    assert clip["atlasIndex"]["links"] == {"FJ1419": "FJ1419", "FJ3216": "FJ3216"}
    extra = index["read_atlas"](index["ATLAS"].with_name("body-extra.glb"))
    for row in (hip | {"id": "FJ1419M"}, disc | {"id": "FJ3217"}):
        with pytest.raises(ValueError):
            index["match"]([row], extra)


@pytest.mark.parametrize(("key", "target", "layer", "name"), [
    ("UM_vastusMedialis", "FJ1443", "superficial", "안쪽넓은근(내측광근)"),
    ("UM_vastusLateralis", "FJ1442", "superficial", "가쪽넓은근(외측광근)"),
    ("UM_vastusIntermedius", "FJ1441", "deep", "중간넓은근(중간광근)"),
    ("FJ1395", "FJ1395", "superficial", "넙다리두갈래근 긴갈래(대퇴이두근 장두)"),
    ("FJ1436", "FJ1436", "superficial", "반힘줄근(반건양근)"),
    ("FJ1487", "FJ1487", "superficial", "위팔노근(상완요골근)"),
    ("FJ1422", "FJ1422", "deep", "엉덩근(장골근)"),
])
def test_muscle_alias_matches_only_the_reviewed_head(key, target, layer, name):
    combined = atlas | index["read_atlas"](index["ATLAS"].with_name("body-extra.glb"))
    row = {"id": key, "name": "오른쪽 " + name, "sourceLayer": layer}
    assert index["match"]([row], combined) == {target: key}
    for wrong in ("왼쪽 " + name, "오른쪽 " + name.split("(")[0] + "(다른 갈래)"):
        with pytest.raises(ValueError):
            index["match"]([row | {"name": wrong}], combined)


@pytest.mark.parametrize("key, target, name", [
    ("Z_sternumBody", "FJ3178", "복장뼈몸통"),
    ("Z_xiphoidProcess", "FJ3153", "칼돌기"),
])
def test_distinct_sternal_parts(key, target, name):
    row = {"id": key, "name": name, "sourceLayer": "bones"}
    assert index["match"]([row], atlas) == {target: key}
    for invalid in [{"name": "복장뼈자루"}, {"sourceLayer": "cartilage"}]:
        with pytest.raises(ValueError):
            index["match"]([row | invalid], atlas)
