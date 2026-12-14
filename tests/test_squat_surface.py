"""Regression checks for the optional squat authoring tool."""

import importlib.util
import os
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "squat", ROOT / "scripts/fit-squat-surface.py"
)
squat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(squat)


def test_unrecognized_edition_stops_before_mesh_access(tmp_path):
    (tmp_path / "motion-manifest.json").write_text("{}")
    with pytest.raises(ValueError, match="motion-manifest.json"):
        squat.read_track(tmp_path, "shallow")


def test_refuses_to_overwrite(tmp_path, monkeypatch):
    output = tmp_path / "existing.npy"
    output.write_bytes(b"keep")
    monkeypatch.setattr("sys.argv", ["fit", "deep", str(tmp_path), str(output)])
    with pytest.raises(SystemExit) as e:
        squat.main()
    assert e.value.code == 2
    assert output.read_bytes() == b"keep"


def test_track_checks_reject_marker_drift_collapse_and_volume_change(monkeypatch):
    np = pytest.importorskip("numpy")
    monkeypatch.setattr(squat, "MARKERS", [0])
    tetrahedron = np.array([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], dtype=float)
    faces = np.array([[0, 1, 2], [1, 3, 2], [0, 3, 1], [0, 2, 3]])
    poses = np.stack([tetrahedron] * 3)
    squat.validate(poses, poses.copy(), faces)
    for frame, vertex, x in [
        (1, 0, 0.0001),
        (1, 1, 0),
        (1, 1, 1.02),
        (0, 1, 0.99),
        (1, 1, np.nan),
    ]:
        changed = poses.copy()
        changed[frame, vertex, 0] = x
        with pytest.raises(ValueError):
            squat.validate(poses, changed, faces)


@pytest.mark.parametrize("depth", ["shallow", "deep"])
def test_reviewed_tracks(depth):
    folder = os.environ.get(f"SQUAT_{depth.upper()}_DIR")
    if not folder:
        pytest.skip("Set the pinned squat clip directory for this offline fit")
    import numpy as np

    tracks, faces = squat.read_track(Path(folder), depth)
    source = tracks[squat.MUSCLE]
    corrected = squat.correct(tracks, faces)
    assert corrected.dtype == np.dtype("<f4")
    assert corrected.shape == source.shape == (121, 2689, 3)
    assert not np.array_equal(corrected, source)
    assert np.array_equal(corrected[:, squat.MARKERS], source[:, squat.MARKERS])
    assert np.array_equal(corrected[[0, -1]], source[[0, -1]])
    # Bottom hold must retain the original rig's sub-millimetre movement.
    displacement = corrected.astype(float) - source
    assert np.max(np.abs(displacement[48:65] - displacement[48])) < 0.00005
    areas = squat.norm(squat.cross_products(source[0].astype(float), faces))
    for position in corrected.astype(float):
        ratio = squat.norm(squat.cross_products(position, faces)) / areas
        assert 0.6 < ratio.min() and ratio.max() < 1.8
