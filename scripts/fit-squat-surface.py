"""Build a candidate right gluteus maximus track from an authorized squat clip.

The output contains only corrected XYZ samples in source vertex order. It must
be reviewed and packaged as a new clip before playback. Python 3.10+, NumPy
and SciPy are required for this optional offline authoring step.
"""

import argparse
import hashlib
import json
from pathlib import Path

# These input pins bind the landmarks and the small fold to a single topology.
EDITIONS = {
    "shallow": "d88a95a211ac0057f53e275191a362c3ddf6db7c77959beb13fa49fae0f5ede7",
    "deep": "61aece3f6b8915c0755065b16091ec4ec4adfa0e25c180e25a7fc85ff0ec90ad",
}
MUSCLE = "FJ1418"
# Vertices within 1.1 model mm of the hip bone, sacrum and femur at rest.
# These preserve the old rig's reference points, not full insertion areas.
MARKERS = [
    670,
    673,
    675,
    676,
    677,
    678,
    679,
    681,
    682,
    685,
    686,
    689,
    797,
    804,
    828,
    858,
    867,
    895,
    896,
    1021,
    1119,
    1138,
    1139,
    264,
    344,
    371,
    383,
    385,
    1304,
    1306,
    1307,
    1942,
]
FOLD_FACES = [432, 433, 438, 441]


def checked(path, expected):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"Unexpected version or damaged input: {path.name}")
    return data


def read_track(folder, depth):
    manifest = json.loads(checked(folder / "motion-manifest.json", EDITIONS[depth]))
    files = manifest["files"]
    rows = json.loads(checked(folder / "mesh.json", files["mesh.json"]["sha256"]))
    data = checked(folder / "motion.bin", files["motion.bin"]["sha256"])
    import numpy as np

    raw = np.frombuffer(data, dtype="<f4").reshape(-1, 3)
    tracks = {}
    for row in rows:
        count = 121 * row["count"]
        tracks[row["id"]] = raw[:count].reshape(121, -1, 3)
        if row["id"] == MUSCLE:
            faces = np.array(row["idx"]).reshape(-1, 3)
        raw = raw[count:]
    return tracks, faces


def norm(x):
    import numpy as np

    return np.linalg.norm(x, axis=-1)


def cross_products(x, f):
    import numpy as np

    a, b, c = x[f.T]
    return np.cross(b - a, c - a)


def volume(x, f):
    import numpy as np

    a, b, c = (x - x.mean(0))[f.T]
    return (a * np.cross(b, c)).sum() / 6


def solve(start, pose, f, locked, clear):
    """Fit a single pose using displacement smoothness and soft shape limits."""
    import numpy as np
    from scipy.sparse import coo_matrix
    from scipy.sparse.linalg import spsolve
    from scipy.optimize import minimize

    # Keep the keyed silhouette, limit changes to the displacement field along one-ring edges.
    N = len(start)
    a, b, c = f.T
    orig = norm(cross_products(start, f))
    now = cross_products(pose, f)
    areas = norm(now)
    n = now / areas[:, None]
    w = orig / np.maximum(orig, 0.20)
    edges = np.unique(
        np.sort(np.concatenate((f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]])), axis=1),
        axis=0,
    )
    i, j = edges.T
    wt = np.clip(6 / norm(pose[i] - pose[j]), 0.5, 2.0)
    L = coo_matrix(
        (np.r_[wt, wt, -wt, -wt], (np.r_[i, j, i, j], np.r_[i, j, j, i])), shape=(N, N)
    ).tocsr()
    L.setdiag(L.diagonal() + 0.08)
    src = np.arange(len(f))

    def acc(k):
        return coo_matrix((np.ones(len(k)), (k, src)), shape=(N, len(f))).tocsr()

    B = acc(b) - acc(a)
    C = acc(c) - acc(a)
    # volume gradient
    V = acc(a) + acc(b) + acc(c)
    alpha = (np.clip((clear - 3) / 6, 0, 1))[:, None]
    alpha[locked] = 0
    direction = spsolve(L, V @ cross_products(pose, f)) * alpha
    direction /= np.max(norm(direction))
    # The small welded fold intersected itself when vertices moved independently.
    group = np.unique(f[FOLD_FACES])
    alpha[group] = alpha[group].min()

    def project(x):
        x[group] = x[group].mean(0)
        return x

    project(direction)
    # Linearized volume-preserving projection and its transpose.
    dv = V @ now
    dv /= (direction * dv).sum()
    e0 = start[b] - start[a]
    e1 = start[c] - start[a]

    def dot(x, y):
        return np.einsum("ij,ij->i", x, y)

    h00 = dot(e1, e1) / orig**2
    h01 = -dot(e0, e1) / orig**2
    h11 = dot(e0, e0) / orig**2

    def objective(z):
        d = project(z.reshape(-1, 3) * alpha)
        d -= direction * (dv * d).sum()
        x = pose + d
        g = L @ d
        energy = 0.5 * (g * d).sum()
        u = x[b] - x[a]
        v = x[c] - x[a]
        cross = np.cross(u, v)
        area = norm(cross)
        # Penalize excessive local contraction/expansion independently of shear.
        diff = area - np.clip(area, 0.74 * orig, 1.55 * orig)
        pressure = np.where(diff < 0, 24, 7) * w * diff / orig
        energy += 0.5 * (diff @ pressure)
        h = cross * (pressure / np.maximum(area, 1e-12))[:, None]
        # Limit changes in the direction of even the thinnest faces
        tang = cross - n * (cross * n).sum(-1)[:, None]
        tangent = 0.24 * tang / np.maximum(orig[:, None], 1)
        h += tangent
        energy += 0.5 * np.sum(tangent * tang)
        # prevent flipped normals in skinny triangles
        orient = (cross * n).sum(-1)
        q = np.minimum(orient - 0.66 * area, 0)
        p = 12 * q / np.maximum(orig, 1)
        energy += 0.5 * q @ p
        h += p[:, None] * (n - 0.66 * cross / np.maximum(area[:, None], 1e-12))
        tu = h00[:, None] * u + h01[:, None] * v
        tv = h01[:, None] * u + h11[:, None] * v
        # Principal stretches from the sum of squares and product.
        trace = dot(u, tu) + dot(v, tv)
        total = np.sqrt(np.maximum(trace + 2 * area / orig, 1e-12))
        gap = np.sqrt(np.maximum(trace - 2 * area / orig, 1e-12))
        hi = (total + gap) * 0.5
        lo = (total - gap) * 0.5
        a1 = np.maximum(hi - 1.87, 0)
        a2 = np.minimum(lo - 0.59, 0)
        p1 = 6 * orig * a1
        p2 = 12 * orig * a2
        energy += 0.5 * (a1 @ p1 + a2 @ p2)
        d1 = (p1 + p2) / total
        d2 = (p1 - p2) / gap
        h += 0.5 * ((d1 - d2) / orig / np.maximum(area, 1e-12))[:, None] * cross
        factor = 0.5 * (d1 + d2)[:, None]
        g += B @ (np.cross(v, h) + factor * tu) + C @ (np.cross(h, u) + factor * tv)
        # Chain rule through the projected displacement.
        g -= dv * (direction * g).sum()
        return energy, project(g * alpha).ravel()

    if ((areas / orig < 1.60) & (areas / orig > 0.66)).all():
        return pose
    res = minimize(
        objective,
        np.zeros(pose.size),
        method="L-BFGS-B",
        jac=True,
        options={"maxiter": 300, "ftol": 1e-10},
    )
    # The iteration cap is intentional. Accept only finite candidates and
    # verify the resulting track independently of the convergence message.
    if not (res.success or res.status == 1) or not np.isfinite(res.x).all():
        raise ValueError(f"Surface fit failed: {res.message}")
    x = pose + project(res.x.reshape(-1, 3) * alpha)
    x -= direction * ((x - pose) * dv).sum()
    # undo any enclosed volume change with a smooth offset, zero at the landmarks
    gradient = direction
    for _ in range(2):
        x += gradient * (
            (volume(pose, f) - volume(x, f))
            / (volume(x + 0.01 * gradient, f) - volume(x, f))
            * 0.01
        )
    return x


def refine(q, x, a):
    """Relax compressed face altitudes along the original tangent planes."""
    import numpy as np
    from scipy.ndimage import gaussian_filter1d

    pins = MARKERS
    A = norm(cross_products(q[0], a))
    initial = x.copy()
    for _ in range(4):
        delta = np.zeros_like(x)
        for n, z in enumerate(x):
            r = norm(cross_products(z, a)) / A
            for i in np.where(r < 0.69)[0]:
                ids = a[i]
                u = z[ids]
                normal = cross_products(q[n], a[[i]])[0]
                normal /= norm(normal)
                edge = np.roll(u, -1, axis=0) - np.roll(u, 1, axis=0)
                grad = np.cross(edge, normal)
                grad[np.isin(ids, pins)] = 0
                # first-order correction in the current face tangent plane
                delta[n, ids] += grad * (0.70 - r[i]) * A[i] / (grad * grad).sum()
        x += gaussian_filter1d(delta, 1, axis=0)
    # Temporal filtering must not introduce movement during the bottom hold.
    x[48:65] = initial[48:65]
    return x.astype("<f4")


def correct(tracks, faces):
    """Solve control poses, then interpolate displacements into the original clip."""
    import numpy as np
    from scipy.spatial import cKDTree
    from scipy.interpolate import CubicSpline

    q = tracks[MUSCLE].astype(float)
    # Cull structures entirely below the muscle before measuring vertex proximity.
    nearby = [
        track
        for name, track in tracks.items()
        if name != MUSCLE and np.any(np.all(track.max(1) >= q.min(1) - 15, axis=1))
    ]
    offsets = np.zeros_like(q)
    # Keep the original timing. 48 through 64 is the lowest pose.
    for lo, hi in [(0, 48), (64, 120)]:
        keys = sorted(set(range(lo, hi, 3)) | {hi})
        values = []
        for i in keys:
            if i == 64:
                values.append(offsets[48])
                continue
            distance = cKDTree(np.vstack([t[i] for t in nearby])).query(q[i])[0]
            values.append(solve(q[0], q[i], faces, MARKERS, distance) - q[i])
        offsets[lo : hi + 1] = CubicSpline(keys, values, bc_type="clamped")(
            np.arange(lo, hi + 1)
        )
    offsets[49:64] = offsets[48]
    # Evaluate the last correction on the Float32 samples used by the player.
    keyed = (q + offsets).astype("<f4").astype(float)
    result = refine(q, keyed, faces)
    validate(q, result, faces)
    return result


def validate(q, result, faces):
    """Reject numerical failures before writing. Intersections need separate review."""
    import numpy as np

    if (
        not np.isfinite(result).all()
        or not np.array_equal(q[:, MARKERS], result[:, MARKERS])
        or not np.array_equal(q[[0, -1]], result[[0, -1]])
    ):
        raise ValueError("Invalid coordinates or changed reference points")
    baseline = norm(cross_products(q[0], faces))
    reference_volume = volume(q[0], faces)
    for pose in result.astype(float):
        ratio = norm(cross_products(pose, faces)) / baseline
        if (
            not np.all((ratio >= 0.5) & (ratio <= 2))
            or abs(volume(pose, faces) / reference_volume - 1) > 0.001
        ):
            raise ValueError("Surface area or volume review required")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("depth", choices=EDITIONS)
    parser.add_argument("folder", type=Path)
    parser.add_argument(
        "output", type=Path, help="New .npy file, never an existing asset"
    )
    args = parser.parse_args()
    if args.output.suffix != ".npy" or args.output.exists():
        parser.error("Choose a new .npy file")
    try:
        import numpy as np
        import scipy
    except ImportError:
        parser.error("Install NumPy and SciPy to use the squat surface fitter")
    result = correct(*read_track(args.folder, args.depth))
    with args.output.open("xb") as target:
        np.save(target, result, allow_pickle=False)


if __name__ == "__main__":
    main()
