"""Catalog publication and precision checks for the optional bone converter."""
import importlib.util
import json
from pathlib import Path
import struct

import pytest

spec = importlib.util.spec_from_file_location(
    "rigid", Path(__file__).resolve().parents[1] / "scripts/pack-rigid-motion.py"
)
rigid = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rigid)


def example(root):
    mesh = [{"id": k, "name": k, "sourceLayer": layer, "count": 4, "idx": [0, 1, 2]}
            for k, layer in [("A", "bones"), ("B", "tendons")]]
    base = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]
    rotated = [1, 2, 3, 1, 3, 3, 0, 2, 3, 1, 2, 4]
    samples = struct.pack("<72f", *(base + rotated + base + [0.003] * 36))
    clips = []
    for name in ("left", "right"):
        folder = root / name
        folder.mkdir()
        files = {}
        for filename, raw in [("motion.bin", samples), ("mesh.json", rigid.encode(mesh)),
                              ("phase-0.jpg", b"preview")]:
            (folder / filename).write_bytes(raw)
            files[filename] = {"bytes": len(raw), "sha256": rigid.digest(raw)}
        identity = {"clip": name, "asset": "asset", "explanation": "test"}
        manifest = rigid.encode({"identity": identity, "schemaVersion": 2, "layout": rigid.FLOAT_LAYOUT,
                                 "coordinateScale": 1, "fps": 24, "frameCount": 3, "files": files})
        (folder / "manifest.json").write_bytes(manifest)
        clips.append({"manifest": name + "/manifest.json", "manifestSha256": rigid.digest(manifest),
                      "identity": identity, "atlasIndex": {"manifestSha256": rigid.digest(manifest), "links": {}}})
    source = root / "original.json"
    source.write_bytes(rigid.encode({"version": 1, "studies": [
        {"clips": clips, "attributions": [{"changes": "original", "license": "test"}]}]}))
    return source, root / "packed.json"


def test_digest_mismatch_aborts_before_publication(tmp_path):
    source, output = example(tmp_path)
    (tmp_path / "left/motion.bin").write_bytes(bytes(288))
    with pytest.raises(ValueError, match="verification"):
        rigid.pack_catalog(source, output)
    assert not output.exists() and not (tmp_path / "packed-clips").exists()


def test_cannot_overwrite_or_escape_root(tmp_path):
    source, output = example(tmp_path)
    with pytest.raises(ValueError, match="new catalog"):
        rigid.pack_catalog(source, source)
    (tmp_path / "packed-clips").mkdir()
    with pytest.raises(ValueError, match="new catalog"):
        rigid.pack_catalog(source, output)
    for name in ["../out", "https://example.com/clip", "/tmp", "dir/../file"]:
        with pytest.raises(ValueError, match="relative"):
            rigid.verified(tmp_path, name, "a" * 64, 128)


def test_converter_preserves_nine_archives_after_adding_source(tmp_path):
    pytest.importorskip("numpy")
    pytest.importorskip("scipy")
    source, output = example(tmp_path)
    data = json.loads(source.read_bytes())
    data["archives"] = [{"catalog": f"{i}.json", "sha256": f"{i:064x}"} for i in range(9)]
    source.write_bytes(rigid.encode(data))
    rigid.pack_catalog(source, output)
    archives = json.loads(output.read_bytes())["archives"]
    assert archives == [{"catalog": source.name, "sha256": rigid.digest(source.read_bytes())}, *data["archives"]]


def test_rejects_unavailable_archive_slot(tmp_path):
    source, output = example(tmp_path)
    data = json.loads(source.read_bytes())
    data["archives"] = [{"catalog": f"{i}.json", "sha256": f"{i:064x}"} for i in range(10)]
    source.write_bytes(rigid.encode(data))
    with pytest.raises(ValueError, match="archive"):
        rigid.pack_catalog(source, output)
    assert not output.exists()


def test_repack_updates_pins_and_preserves_samples_and_original(tmp_path):
    pytest.importorskip("numpy")
    pytest.importorskip("scipy")
    source, output = example(tmp_path)
    old = source.read_bytes()
    rigid.pack_catalog(source, output)
    assert source.read_bytes() == old
    catalog = json.loads(output.read_bytes())
    assert catalog["archives"] == [{"catalog": source.name, "sha256": rigid.digest(old)}]
    study = catalog["studies"][0]
    assert study["attributions"][0]["license"] == "test"
    for i, clip in enumerate(study["clips"]):
        prior = json.loads(old)["studies"][0]["clips"][i]
        path = tmp_path / clip["manifest"]
        manifest = json.loads(path.read_bytes())
        assert manifest["sourceManifestSha256"] == prior["manifestSha256"]
        assert manifest["schemaVersion"] == 3 and manifest["layout"] == rigid.RIGID_LAYOUT
        assert rigid.digest(path.read_bytes()) == clip["manifestSha256"] == clip["atlasIndex"]["manifestSha256"]
        data = path.with_name("motion.bin").read_bytes()
        assert manifest["files"]["motion.bin"] == {"bytes": len(data), "sha256": rigid.digest(data)}
        assert len(data) == (12 + 21 + 36) * 4
        assert data[-144:] == (tmp_path / "left/motion.bin").read_bytes()[-144:]
        assert path.with_name("phase-0.jpg").read_bytes() == b"preview"
        assert struct.unpack_from("<7f", data, 19 * 4) == pytest.approx(
            [0, 0, 0.5**0.5, 0.5**0.5, 1, 2, 3], abs=1e-6)


def test_rejects_deformation_and_cleans_up_second_clip_failure(tmp_path):
    np = pytest.importorskip("numpy")
    pytest.importorskip("scipy")
    mesh = [{"id": "A", "count": 4, "sourceLayer": "bones", "idx": [0, 1, 2]}]
    frames = np.stack([np.eye(4, 3, dtype="<f4")] * 3)
    for value in (2, -1, np.nan, np.inf):
        frames[1, 0, 0] = value
        with pytest.raises(ValueError):
            rigid.pack_samples(mesh, frames.tobytes(), 3)
    source, output = example(tmp_path)
    (tmp_path / "right/phase-0.jpg").write_bytes(b"corrupt")
    with pytest.raises(ValueError, match="verification"):
        rigid.pack_catalog(source, output)
    assert not output.exists() and not (tmp_path / "packed-clips").exists()


@pytest.mark.parametrize("name", ["candidate#2.json", "data?.json", "catalog", "a%20b.json"])
def test_rejects_unsafe_output_basename(tmp_path, name):
    source, _ = example(tmp_path)
    with pytest.raises(ValueError, match="name"):
        rigid.pack_catalog(source, tmp_path / name)
    assert not (tmp_path / name).exists()


@pytest.mark.parametrize("size", [None, True, 0, 288.0, "288"])
def test_rejects_invalid_size_even_when_hash_matches(tmp_path, size):
    source, output = example(tmp_path)
    manifest = tmp_path / "left/manifest.json"
    header = json.loads(manifest.read_bytes())
    header["files"]["motion.bin"]["bytes"] = size
    manifest.write_bytes(rigid.encode(header))
    data = json.loads(source.read_bytes())
    data["studies"][0]["clips"][0]["manifestSha256"] = rigid.digest(manifest.read_bytes())
    source.write_bytes(rigid.encode(data))
    with pytest.raises(ValueError, match="size"):
        rigid.pack_catalog(source, output)
    assert not output.exists() and not (tmp_path / "packed-clips").exists()
