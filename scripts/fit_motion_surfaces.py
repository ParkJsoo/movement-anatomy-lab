"""Offline correction fields for authored meshes in millimetres.

These kernels propose offsets, not collision-free geometry. Use trusted
coordinates, per-edition landmarks and an independent intersection check.
"""

import numpy as np
from scipy import sparse
from scipy.optimize import minimize
from scipy.spatial import cKDTree


def _points(value, shape):
    x = np.asarray(value, dtype=float)
    if x.shape != shape or not np.isfinite(x).all():
        raise ValueError("Expected finite coordinates with matching dimensions")
    return x


def _indices(value, size, *, faces=False):
    ids = np.asarray(value)
    valid = (ids.ndim == 2 and ids.shape[1] == 3) if faces else ids.ndim == 1
    if (
        not valid
        or not ids.size
        or ids.dtype.kind not in "iu"
        or ids.min() < 0
        or ids.max() >= size
    ):
        raise ValueError("Expected nonempty in-range integer indices")
    return ids.astype(np.intp, copy=False)


def _norm(x):
    return np.linalg.norm(x, axis=-1)


def _dot(a, b):
    return np.einsum("...i,...i->...", a, b)


def _closest(query, tri):
    # A nearest centroid bounds the minimum distance. Keep all triangles
    # whose bounding spheres overlap the corresponding search ball.
    cen = tri.mean(1)
    rad = _norm(tri - cen[:, None]).max(1)
    tree = cKDTree(cen)
    ub = tree.query(query)[0]
    pool = tree.query_ball_point(query, ub + rad.max() + 1e-7)
    i = np.repeat(np.arange(len(query)), [len(r) for r in pool])
    j = np.concatenate(pool).astype(int)
    ok = _norm(cen[j] - query[i]) <= ub[i] + rad[j] + 1e-7
    i = i[ok]
    j = j[ok]
    a, b, c = tri[j].transpose(1, 0, 2)
    p = query[i]
    n = np.cross(b - a, c - a)
    nn = _dot(n, n)
    d = n * (_dot(n, a - p) / np.maximum(nn, 1e-24))[:, None]
    inside = nn > 1e-24
    best = np.full_like(d, np.inf)
    for x, y in [(a, b), (b, c), (c, a)]:
        e = y - x
        inside &= _dot(np.cross(e, p - x), n) >= 0
        h = x - p + e * np.clip(_dot(e, p - x) / np.maximum(_dot(e, e), 1e-24), 0, 1)[:, None]
        best = np.where((_dot(h, h) < _dot(best, best))[:, None], h, best)
    d = np.where(inside[:, None], d, best)
    order = np.lexsort((_dot(d, d), i))
    return d[order[np.r_[True, np.diff(i[order]) != 0]]]


def _laplace(x, t):
    e = np.unique(np.sort(t[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1), axis=0)
    a, b = e.T
    w = 1 / np.maximum(_norm(x[a] - x[b]), 0.3)
    w /= np.median(w)
    return sparse.coo_matrix(
        (np.r_[w, w, -w, -w], (np.r_[a, b, a, b], np.r_[a, b, b, a])), shape=(len(x), len(x))
    ).tocsc()


def tendon_offsets(muscle, faces, tendon, tendon_faces, markers, locked, *, rest=None):
    """Return one pose's screened displacement towards a separate tendon.

    Only the muscle end within 36 mm of the markers can move. Use this on
    individual poses before temporal smoothing and collision attenuation.
    """
    x = _points(muscle, (len(muscle), 3))
    y = _points(tendon, (len(tendon), 3))
    t = _indices(faces, len(x), faces=True)
    f = _indices(tendon_faces, len(y), faces=True)
    ids = _indices(markers, len(x))
    lock = _indices(locked, len(x))
    if np.intersect1d(ids, lock).size:
        raise ValueError("A tendon marker cannot be locked")
    reference = x if rest is None else _points(rest, x.shape)
    active = cKDTree(reference[ids]).query(reference)[0] < 36
    active[lock] = False
    weights = np.zeros(len(x))
    weights[ids] = 40
    mat = _laplace(reference, t) + sparse.diags(weights + 0.18)
    rhs = np.zeros_like(x)
    rhs[ids] = 40 * _closest(x[ids], y[f])
    rhs[active] = sparse.linalg.splu(mat[active][:, active].tocsc()).solve(rhs[active])
    return _points(rhs, x.shape)


def _shell(rest, pose, faces, locked, clearance):
    N = len(rest)
    rest = _points(rest, (N, 3))
    source = _points(pose, rest.shape)
    t = _indices(faces, N, faces=True)
    T = len(t)
    locked = _indices(locked, N)
    clear = _points(clearance, (N,))
    if np.any(clear < 0):
        raise ValueError("Invalid clearance")
    a, b, c = t.T
    st = np.cross(rest[b] - rest[a], rest[c] - rest[a])
    s0 = _norm(st)
    ref = np.cross(source[b] - source[a], source[c] - source[a])
    s1 = _norm(ref)
    if min(s0.min(), s1.min()) <= 1e-12:
        raise ValueError("Degenerate face")
    edges = t[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2)
    # Pair opposite directed edges. A single volume constraint cannot be
    # shared by disconnected shells, even when they touch at a vertex.
    forward = np.lexsort((edges[:, 1], edges[:, 0]))
    reverse = np.lexsort((edges[:, 0], edges[:, 1]))
    ordered = edges[forward]
    if np.any(np.all(ordered[1:] == ordered[:-1], axis=1)) or not np.array_equal(
        ordered, edges[reverse, ::-1]
    ):
        raise ValueError("Expected a closed, consistently wound surface")
    neighbors = sparse.coo_matrix((np.ones(len(edges)), (forward // 3, reverse // 3)), shape=(T, T))
    if (
        sparse.csgraph.connected_components(neighbors, return_labels=False) != 1
        or len(np.unique(t)) != N
    ):
        raise ValueError("Expected a single shell without unused vertices")
    rest_volume = _dot(st, rest[a] - rest.mean(0)).sum() / 6
    pose_volume = _dot(ref, source[a] - source.mean(0)).sum() / 6
    if rest_volume * pose_volume <= 0:
        raise ValueError("Collapsed or inverted volume")
    return source, t, locked, clear, st, ref, rest_volume, pose_volume


def volume_offsets(rest, pose, faces, locked, clearance):
    """Propose a smooth volume correction for a single closed muscle in mm.

    The per-vertex budget is 36% of clearance beyond 0.08 mm, capped at
    2.5 mm. Test the result against neighbouring faces and across time.
    """
    x, t, pins, clear, _, normals, target, initial = _shell(rest, pose, faces, locked, clearance)
    delta = target - initial
    if abs(delta) <= 1e-12 * abs(target):
        return np.zeros_like(x)

    # Sum incident face contributions to the gradient of signed volume.
    gradient = (
        np.column_stack(
            [
                np.bincount(t.ravel(), weights=np.repeat(component, 3), minlength=len(x))
                for component in normals.T
            ]
        )
        / 6
    )
    graph = _laplace(x, t)
    graph.setdiag(graph.diagonal() + 0.18)
    field = sparse.linalg.spsolve(graph, gradient)
    field /= np.maximum(_norm(field)[:, None], 1e-8)
    budget = np.minimum(2.5, np.maximum(clear - 0.08, 0) * 0.36)
    budget[pins] = 0
    field *= np.minimum(budget / 0.55, 1)[:, None]
    # Smooth transitions around fixed landmarks before clipping each offset.
    graph.setdiag(0)
    neighbors = -graph
    degree = neighbors.sum(1).A1
    for _ in range(3):
        field = 0.55 * field + 0.45 * (neighbors @ field) / degree[:, None]
        field[budget == 0] = 0
    field *= np.sign(delta)
    rate = np.sum(gradient * field)
    if rate * delta <= 0:
        return np.zeros_like(x)
    scale = min(abs(delta / rate) * 0.925, 3.0)
    cap = budget / np.maximum(_norm(field), 1e-8)
    a, b, c = t.T
    # Re-evaluate actual volume after saturation. Retain the closest
    # non-inverted trial if the last iteration would overshoot.
    best = np.zeros_like(x)
    error = abs(delta)
    for _ in range(4):
        offsets = field * np.minimum(scale, cap)[:, None]
        z = x + offsets
        n = np.cross(z[b] - z[a], z[c] - z[a])
        volume = _dot(n, z[a] - z.mean(0)).sum() / 6
        change = volume - initial
        if change * delta <= 0:
            break
        if volume * target > 0 and abs(volume - target) < error:
            best, error = offsets, abs(volume - target)
        scale = min(scale * (0.925 * delta / change), 3.0)
    return _points(best, x.shape)


def surface_offsets(rest, pose, faces, locked, clearance, *, uniform=False, steps=68):
    """Fit a consistently wound closed shell, returning XYZ offsets in mm.

    clearance is the nonnegative distance to surrounding structures per vertex.
    It tapers the volume correction and mobility, not a hard collision bound.
    uniform uses unit normals and stronger principal stretch regularization.
    """
    if not isinstance(steps, int) or steps <= 0:
        raise ValueError("Invalid iteration budget")
    rest = _points(rest, (len(rest), 3))
    source, t, locked, clear, st, ref, rest_volume, pose_volume = _shell(
        rest, pose, faces, locked, clearance
    )
    N, T = len(rest), len(t)
    a, b, c = t.T
    s0, s1 = _norm(st), _norm(ref)
    normal = ref / s1[:, None]

    def scatter(i):
        return sparse.coo_matrix((np.ones(T), (i, np.arange(T))), shape=(N, T)).tocsr()

    A, B, C = map(scatter, t.T)
    sumv = A + B + C
    u0 = rest[b] - rest[a]
    v0 = rest[c] - rest[a]
    h00 = _dot(v0, v0) / s0**2
    h11 = _dot(u0, u0) / s0**2
    h01 = -_dot(u0, v0) / s0**2
    L = _laplace(source, t)
    L.setdiag(L.diagonal() + 0.14)
    # Keep short, extremely thin triangles stable
    w = np.maximum(0.05, np.minimum(s0, 22))
    w *= np.clip(s0 / 0.8, 0.04, 1)
    mob = np.clip((clear - 0.3) / 2, 0, 1.0)
    mob[locked] = 0
    # Normal field from graph diffusion, taper away from nearby surfaces
    dv = sumv @ ref / 6
    z = sparse.linalg.spsolve(L, dv)
    if uniform:
        z /= np.maximum(_norm(z)[:, None], 1e-8)
    z *= np.clip((clear[:, None] - 1.2) / (5 if uniform else 4), 0, 1)
    z[locked] = 0
    den = np.sum(z * dv)
    if den < 1e-8:
        return np.zeros_like(rest)
    z /= den
    target = (rest_volume - pose_volume) * 0.75
    # Cap the initial volume bias. Residual offsets still need screening.
    target = np.sign(target) * min(
        abs(target),
        1 / max(np.max(_norm(z) / np.maximum((0.48 if uniform else 0.55) * clear, 0.1)), 1e-15),
    )
    bias = target * z
    B -= A
    C -= A

    def obj(q):
        dr = q.reshape(-1, 3) * mob[:, None]
        # Make the residual orthogonal to the linearized volume gradient.
        dr -= z * np.sum(dr * dv)
        d = dr + bias
        x = source + d
        g = L @ dr
        E = 0.5 * np.sum(dr * g)
        u = x[b] - x[a]
        v = x[c] - x[a]
        n = np.cross(u, v)
        area = np.maximum(_norm(n), 1e-12)
        ratio = area / s0
        tu = h00[:, None] * u + h01[:, None] * v
        tv = h11[:, None] * v + h01[:, None] * u
        # Invariants of the surface metric give both principal stretches.
        tr = _dot(tu, u) + _dot(tv, v)
        plus = np.sqrt(np.maximum(tr + 2 * ratio, 1e-15))
        minus = np.sqrt(np.maximum(tr - 2 * ratio, 1e-15))
        hi = (plus + minus) / 2
        lo = (plus - minus) / 2
        big = np.maximum(hi - (1.74 if uniform else 1.84), 0)
        small = np.minimum(lo - (0.625 if uniform else 0.59), 0)
        stretch = ratio - np.clip(ratio, 0.61, 1.81)
        p = big * (29 if uniform else 11) * w
        r = small * (46 if uniform else 36) * w
        s = stretch * 15 * w
        E += 0.5 * (big @ p + small @ r + stretch @ s)
        dt = 0.25 * ((p + r) / plus + (p - r) / minus)
        ds = 0.5 * ((p + r) / plus - (p - r) / minus) + s
        h = n * (ds / (area * s0))[:, None]
        # Penalize surface reversal relative to the authored pose.
        orient = _dot(n, normal) / s1
        turn = np.minimum(orient - 0.68 * area / s1, 0)
        penalty = turn * 25 * w
        E += 0.5 * turn @ penalty
        h += (normal - 0.68 * n / area[:, None]) * (penalty / s1)[:, None]
        g += B @ (np.cross(v, h) + (2 * dt)[:, None] * tu) + C @ (
            np.cross(h, u) + (2 * dt)[:, None] * tv
        )
        g -= dv * np.sum(z * g)
        return E, (g * mob[:, None]).ravel()

    def limit_volume(offset):
        # The gradient is first-order. Backtrack on the actual signed
        # volume, allowing 0.5% drift for initially isochoric shear.
        tolerance = max(abs(pose_volume - rest_volume), 0.005 * abs(rest_volume))
        for _ in range(16):
            x = source + offset
            normals = np.cross(x[b] - x[a], x[c] - x[a])
            volume = _dot(normals, x[a] - x.mean(0)).sum() / 6
            if volume * rest_volume > 0 and abs(volume - rest_volume) <= tolerance:
                return _points(offset, rest.shape)
            offset = offset * 0.5
        return np.zeros_like(source)

    if obj(np.zeros(N * 3))[0] < 1e-12:
        return limit_volume(bias)
    r = minimize(
        obj, np.zeros(N * 3), method="L-BFGS-B", jac=True, options={"maxiter": steps, "maxcor": 5}
    )
    if not np.isfinite(r.fun) or r.status not in (0, 1):
        raise ValueError("Surface optimization failed")
    dr = r.x.reshape(-1, 3) * mob[:, None]
    return limit_volume(bias + dr - z * np.sum(dr * dv))


def principal_stretches(rest, pose, faces):
    """Return minimum and maximum in-plane length ratios for each triangle.

    The input faces must correspond vertex for vertex. Rigid motion has unit
    stretches. A reflected face can also have unit stretches, so test normals
    and intersections separately.
    """
    x = _points(rest, (len(rest), 3))
    y = _points(pose, x.shape)
    t = _indices(faces, len(x), faces=True)
    # Express the two reference edges in an orthonormal tangent frame.
    a, b, c = x[t].transpose(1, 0, 2)
    u, v = b - a, c - a
    length = _norm(u)
    area = _norm(np.cross(u, v))
    if np.any(area <= np.finfo(float).eps * np.maximum(length, _norm(v)) ** 2):
        raise ValueError("Reference triangles must span a plane")
    shear = _dot(u, v) / length**2
    a, b, c = y[t].transpose(1, 0, 2)
    along = (b - a) / length[:, None]
    across = (c - a - shear[:, None] * (b - a)) * (length / area)[:, None]
    return np.linalg.svd(np.stack([along, across], axis=2), compute_uv=False)[:, ::-1]


def refine_attachment_patch(track, faces, markers, radii):
    """Subdivide attachment corners without moving the surface.

    Return a frames × vertices × 3 track, faces and one original face index
    per new face. Original vertex indices remain valid. Each radius in mm
    caps its marker's support along incident edges over the entire motion.
    Apply corrected trajectories to the markers after subdivision.
    """
    points = np.asarray(track, dtype=float)
    if points.ndim != 3 or points.shape[2] != 3 or not len(points) or not np.isfinite(points).all():
        raise ValueError("Expected a finite nonempty XYZ track")
    size = points.shape[1]
    triangles = _indices(faces, size, faces=True)
    ids = _indices(markers, size)
    widths = _points(radii, ids.shape)
    support = dict(zip(ids, widths))
    if len(support) != len(ids) or np.any(widths <= 0) or not np.isin(ids, triangles).all():
        raise ValueError("Expected distinct mesh markers with positive radii")

    cuts, added, refined, parents = {}, [], [], []

    def cut(i, j):
        # Adjacent faces reuse the same cut. Two marked ends of one edge
        # have separate cuts with a strip of the original surface between.
        if (i, j) not in cuts:
            edge = points[:, j] - points[:, i]
            lengths = _norm(edge)
            if np.any(lengths == 0):
                raise ValueError("Collapsed attachment edge")
            fraction = min(0.39, support[i] / lengths.max())
            position = points[:, i] + fraction * edge
            if np.any(np.all(position == points[:, i], axis=1)):
                raise ValueError("Attachment radius below coordinate precision")
            cuts[i, j] = size + len(added)
            added.append(position)
        return cuts[i, j]

    for parent, row in enumerate(triangles):
        if not any(i in support for i in row):
            refined.append(row)
            parents.append(parent)
            continue
        a, b, c = points[:, row].transpose(1, 0, 2)
        if np.any(_norm(np.cross(b - a, c - a)) == 0):
            raise ValueError("Collapsed attachment face")
        polygon = []
        for j, i in enumerate(row):
            if i in support:
                left, right = cut(i, row[j - 1]), cut(i, row[(j + 1) % 3])
                refined.append([i, right, left])
                parents.append(parent)
                polygon.extend([left, right])
            else:
                polygon.append(i)

        # Clipping corners leaves a convex polygon. Prefer well-shaped ears
        # in the rest pose and reuse that winding and topology for all frames.
        vertices = np.array([points[0, i] if i < size else added[i - size][0] for i in polygon])
        while len(polygon) > 3:
            u = np.roll(vertices, 1, axis=0) - vertices
            v = np.roll(vertices, -1, axis=0) - vertices
            score = _norm(np.cross(u, v)) / (_dot(u, u) + _dot(v, v) + _dot(u - v, u - v))
            j = np.argmax(score)
            refined.append([polygon[j - 1], polygon[j], polygon[(j + 1) % len(polygon)]])
            parents.append(parent)
            polygon.pop(j)
            vertices = np.delete(vertices, j, axis=0)
        refined.append(polygon)
        parents.append(parent)

    result = np.concatenate([points, np.stack(added, axis=1)], axis=1)
    refined, parents = np.asarray(refined), np.asarray(parents)
    # Distinct cuts can round to the same position on nearly parallel edges.
    # Check only affected faces, one pose at a time for long tracks.
    changed = (refined >= size).any(axis=1)
    children = refined[changed]
    original = triangles[parents[changed]]
    for pose in result:
        a, b, c = pose[children].transpose(1, 0, 2)
        normal = np.cross(b - a, c - a)
        a, b, c = pose[original].transpose(1, 0, 2)
        alignment = _dot(normal, np.cross(b - a, c - a))
        if not np.all(np.isfinite(alignment) & (alignment > 0)):
            raise ValueError("Attachment patch lost orientation or precision")
    return result, refined, parents
