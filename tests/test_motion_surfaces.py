"""Synthetic shells for the optional NumPy/SciPy authoring kernels."""

import importlib.util
from pathlib import Path

import pytest

np = pytest.importorskip("numpy")
pytest.importorskip("scipy")
spec = importlib.util.spec_from_file_location(
    "fit_motion_surfaces", Path(__file__).resolve().parents[1] / "scripts/fit_motion_surfaces.py"
)
fit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fit)

REST = np.array([[0.0, 0, 0], [8, 0, 0], [0, 8, 0], [0, 0, 8]])
FACES = np.array([[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]])
CLEAR = np.full(4, 30.0)


def volume(x):
    return np.linalg.det(x[1:] - x[0]) / 6


@pytest.mark.parametrize("uniform", [False, True])
def test_volume_moves_toward_rest_and_pins_hold(uniform):
    x = REST.copy()
    x[3, 2] = 5
    d = fit.surface_offsets(REST, x, FACES, [0, 1, 2], CLEAR, uniform=uniform)
    np.testing.assert_array_equal(d[:3], 0)
    assert volume(x) < volume(x + d) < volume(REST)
    assert x[3, 2] == 5


def test_rigid_motion_has_no_residual_and_no_space_freezes_pose():
    x = REST[:, [1, 2, 0]] + [8, 7, 3]
    np.testing.assert_allclose(fit.surface_offsets(REST, x, FACES, [0], CLEAR), 0, atol=1e-10)
    x[3, 1] *= 2
    np.testing.assert_array_equal(fit.surface_offsets(REST, x, FACES, [0], CLEAR * 0), 0)


def test_volume_preserving_shear_is_regularized():
    x = REST.copy()
    x[3, 0] = 24
    assert volume(x) == pytest.approx(volume(REST))
    d = fit.surface_offsets(REST, x, FACES, [0, 1, 2], CLEAR)
    assert 0 < (x + d)[3, 0] < 24
    np.testing.assert_array_equal(d[:3], 0)
    assert volume(x + d) == pytest.approx(volume(REST))


def test_end_follows_nearest_point_and_does_not_pull_bone_or_distant_vertices():
    y = np.array([[-2, -2, 2], [8, -2, 2], [-2, 8, 2]])
    x = REST.copy()
    x[3, 2] = 40
    d = fit.tendon_offsets(x, FACES, y, [[0, 1, 2]], [0], [2])
    np.testing.assert_array_equal(d[[2, 3]], 0)
    np.testing.assert_allclose(d[:, :2], 0, atol=1e-10)
    assert 0 < d[1, 2] < d[0, 2] < 2
    with pytest.raises(ValueError):
        fit.tendon_offsets(x, FACES, y, [[0, 1, 2]], [0], [0])


def test_projection_includes_edges_and_long_triangles_with_distant_centres():
    t = np.array([[[0, 0, 0], [100, 0, 0], [0, 1, 0]], [[0, 0, 4], [1, 0, 4], [0, 1, 4]]], float)
    q = np.array([[1, 0.1, 1], [2, -1, 0], [-1, -1, 0]])
    np.testing.assert_allclose(
        q + fit._closest(q, t), [[1, 0.1, 0], [2, 0, 0], [0, 0, 0]], atol=1e-9
    )


@pytest.mark.parametrize(
    "faces,locked,clear,pose",
    [
        (FACES[:-1], [0], CLEAR, REST),
        (FACES, [0], CLEAR, -REST),
        (FACES, [0], CLEAR, REST * 0),
        (FACES, [-1], CLEAR, REST),
        (FACES, [0], -CLEAR, REST),
        (FACES, [0], CLEAR, REST + np.nan),
        (FACES, [0], CLEAR[:2], REST),
        (FACES + 1, [0], CLEAR, REST),
    ],
)
def test_invalid_inputs(faces, locked, clear, pose):
    with pytest.raises(ValueError):
        fit.surface_offsets(REST, pose, faces, locked, clear)


def test_disconnected_shell_cannot_absorb_another_shells_volume_loss():
    rest = np.vstack([REST, REST * 0.75 + [30, 0, 0]])
    pose = rest.copy()
    pose[3, 2] = 4
    with pytest.raises(ValueError, match="single shell"):
        fit.surface_offsets(
            rest, pose, np.vstack([FACES, FACES + 4]), [0, 1, 2, 3], np.tile(CLEAR, 2)
        )


@pytest.mark.parametrize("uniform", [False, True])
def test_large_compression_cannot_overshoot_and_increase_volume_error(uniform):
    pose = REST * 0.5
    d = fit.surface_offsets(REST, pose, FACES, [0], CLEAR, uniform=uniform)
    assert 0 < volume(pose + d)
    assert abs(volume(pose + d) - volume(REST)) < abs(volume(pose) - volume(REST))


@pytest.mark.parametrize("scale", [0.15, 0.7, 1.2, 2.0])
@pytest.mark.parametrize("faces", [FACES, FACES[:, ::-1]])
def test_volume_field_honors_pins_and_clearance(scale, faces):
    x = REST * scale
    clearance = np.array([4, 0.02, 0.29, 30])
    d = fit.volume_offsets(REST, x, faces, [0], clearance)
    np.testing.assert_array_equal(d[:2], 0)
    assert np.all(
        np.linalg.norm(d, axis=1) <= np.minimum(2.5, 0.36 * np.maximum(0, clearance - 0.08)) + 1e-12
    )
    assert abs(volume(x + d) - volume(REST)) < abs(volume(x) - volume(REST))
    assert volume(x + d) > 0


def test_volume_field_is_equivariant_and_stops_without_clearance():
    x = REST * 0.82
    d = fit.volume_offsets(REST, x, FACES, [0], CLEAR)
    offset = np.array([300, 400, -50])
    moved = fit.volume_offsets(
        REST[:, [2, 0, 1]] + offset, x[:, [2, 0, 1]] + offset, FACES, [0], CLEAR
    )
    np.testing.assert_allclose(moved, d[:, [2, 0, 1]], atol=1e-10)
    np.testing.assert_array_equal(fit.volume_offsets(REST, x, FACES, [0], CLEAR * 0), 0)
    np.testing.assert_array_equal(fit.volume_offsets(REST, REST + offset, FACES, [0], CLEAR), 0)
    with pytest.raises(ValueError):
        fit.volume_offsets(REST, x, FACES[:-1], [0], CLEAR)


def test_zero_budget_vertices_do_not_bias_the_volume_gradient():
    rest = np.array([[6.0, 8, 4], [4, 7, 3], [6, 2, 1], [1, 2, 3]])
    pose = 0.98 * rest
    clearance = [0.05, 0.05, 0.05, 2.0]
    d = fit.volume_offsets(rest, pose, FACES, [0], clearance)
    pinned = fit.volume_offsets(rest, pose, FACES, [0, 1, 2], clearance)
    np.testing.assert_array_equal(d, pinned)
    assert abs(volume(pose + d) - volume(rest)) < abs(volume(pose) - volume(rest))


def test_principal_stretches_detect_shear_and_are_independent_of_pose_and_winding():
    rest = np.array([[1.0, 2, 3], [2, 3, 3], [1, 5, 3]])
    faces = [[0, 1, 2], [1, 0, 2], [2, 1, 0]]
    rotation = np.array([[0, 1, 0], [0, 0, 1], [1, 0, 0]])
    np.testing.assert_allclose(fit.principal_stretches(rest, rest @ rotation + 4, faces), 1)
    shear = np.array([[1.0, 2, 0], [0, 1, 0], [0, 0, 1]])
    ratios = fit.principal_stretches(rest, rest @ shear @ rotation, faces)
    np.testing.assert_allclose(ratios, np.tile([np.sqrt(2) - 1, np.sqrt(2) + 1], (3, 1)))
    np.testing.assert_allclose(fit.principal_stretches(rest, rest * 0, faces), 0)
    with pytest.raises(ValueError, match="span a plane"):
        fit.principal_stretches(rest * 0, rest, faces)


@pytest.mark.parametrize("markers", [[0], [0, 1], [0, 1, 2, 3]])
def test_refined_patch_shares_every_cut_and_tracks_original_surface(markers):
    track = np.stack([REST, REST * [3, 0.8, 1.2] + 27, REST])
    refined, faces, parents = fit.refine_attachment_patch(track, FACES, markers, [0.6] * len(markers))
    np.testing.assert_array_equal(refined[:, :4], track)
    np.testing.assert_array_equal(refined[0], refined[-1])
    assert refined.shape[1] == 4 + 3 * len(markers)
    assert len(faces) == 4 + 6 * len(markers)
    edges = np.concatenate([faces[:, [i, (i + 1) % 3]] for i in range(3)])
    assert len(np.unique(edges, axis=0)) == len(edges)
    assert set(map(tuple, edges)) == set(map(tuple, edges[:, ::-1]))
    for pose, original in zip(refined, track):
        a, b, c = pose[faces].transpose(1, 0, 2)
        normals = np.cross(b - a, c - a)
        a, b, c = original[FACES].transpose(1, 0, 2)
        reference = np.cross(b - a, c - a)
        assert np.all(np.sum(normals * reference[parents], axis=1) > 0)
        summed = np.zeros_like(reference)
        np.add.at(summed, parents, normals)
        np.testing.assert_allclose(summed, reference, atol=1e-12)
        for i in markers:
            adjacent = edges[edges[:, 0] == i, 1]
            assert np.all(adjacent >= 4)
            assert np.linalg.norm(pose[adjacent] - pose[i], axis=1).max() <= 0.6 + 1e-12


def test_attachment_patch_rejects_invalid_markers_and_collapsed_motion():
    track = np.stack([REST, REST])
    for markers, radii in [([0, 0], [1, 1]), ([2], [0]), ([4], [1]), ([1], [np.nan]), ([2], [])]:
        with pytest.raises(ValueError):
            fit.refine_attachment_patch(track, FACES, markers, radii)
    track[1, 2] = track[1, 1]
    with pytest.raises(ValueError, match="Collapsed"):
        fit.refine_attachment_patch(track, FACES, [0], [1])


def test_attachment_patch_rejects_distinct_cuts_that_round_to_one_point():
    track = np.array([[[1000.0, 1000, 0], [1001, 1000, 0], [1001, 1000.01, 0]]])
    with pytest.raises(ValueError, match="precision"):
        fit.refine_attachment_patch(track, [[0, 1, 2]], [0], [1e-12])
