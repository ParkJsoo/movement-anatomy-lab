"""Build the educational body map from the pinned BodyParts3D archive."""
import argparse
import csv
import gzip
import json
import math
from pathlib import Path
import runpy
import struct
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = runpy.run_path(str(ROOT / 'scripts/build-anatomy-assets.py'))
CREDIT = ('BodyParts3D, © The Database Center for Life Science licensed under '
          'CC Attribution 4.0 International')
CENTRAL = {
    'head': '3200 이마뼈|3309 뒤통수뼈|3289 아래턱뼈',
    'neck': '3176 고리뼈|3177 중쇠뼈|3161 목뼈3|3164 목뼈4|3167 목뼈5|3170 목뼈6|3172 목뼈7',
    'upper-back': '|'.join(f'{id} 등뼈{i}' for i,id in enumerate(
        [3158,3160,3163,3166,3169,3171,3173,3174,3175,3154,3155,3156], 1)),
    'lower-back': '3157 허리뼈1|3159 허리뼈2|3162 허리뼈3|3165 허리뼈4|3168 허리뼈5',
    'chest': '3290 복장뼈자루|3178 복장뼈몸통|3153 칼돌기',
    'hip': '3393 엉치뼈',
}
# Each paired element is resolved against its own side's concept and OBJ header.
PAIRED = {
    'head': '3380 마루뼈|3386 관자뼈|3392 광대뼈|3375 위턱뼈|3378 코뼈',
    'neck': '1595 목빗근',
    'shoulder': '3384 어깨뼈|3362 빗장뼈|1468 어깨세모근 빗장부분|1467 어깨세모근 봉우리부분|1513 어깨세모근 가시부분|1504 어깨밑근|1506 가시위근|1500 가시아래근|1508 작은원근',
    'upper-arm': '3368 위팔뼈|1478 위팔두갈래근 긴갈래|1512 위팔두갈래근 짧은갈래|1477 위팔세갈래근 가쪽갈래|1479 위팔세갈래근 긴갈래',
    'elbow': '1486 위팔근|1489 짧은노쪽손목폄근|1474 원엎침근 위팔갈래|1496 노쪽손목굽힘근',
    'forearm': '3349 노뼈|3391 자뼈|1492 손가락폄근|1497 깊은손가락굽힘근|1498 긴엄지굽힘근',
    'wrist-hand': '1471 굽힘근지지띠|3383 손배뼈|3374 반달뼈|3390 세모뼈|3382 콩알뼈|3388 큰마름뼈|3389 작은마름뼈|3361 알머리뼈|3367 갈고리뼈|3350 첫째 손허리뼈|3352 둘째 손허리뼈|3354 셋째 손허리뼈|3356 넷째 손허리뼈|3358 다섯째 손허리뼈',
    'chest': '1447 큰가슴근 빗장부분|1464 큰가슴근 복장갈비부분|1446 큰가슴근 배부분|' +
             '|'.join(f'{id} 갈비뼈{i}' for i,id in enumerate(
                 [3334,3336,3338,3340,3342,3344,3346,3347,3348,3330,3331,3332], 1)),
    'upper-back': '1520 등세모근 아래부분|1554 등세모근 중간부분|1521 등세모근 위부분',
    'lower-back': '1535 가장긴근 가슴부분',
    'abdomen': '1452 배바깥빗근',
    'hip': '3152 볼기뼈|1418 큰볼기근',
    'thigh': '3365 넙다리뼈|1433 넙다리곧은근|1434 넙다리빗근|1395 넙다리두갈래근 긴갈래|1442 가쪽넓은근|1443 안쪽넓은근',
    'knee': '3381 무릎뼈',
    'calf': '3387 정강뼈|3366 종아리뼈|1439 앞정강근|1437 가자미근|1397 장딴지근 안쪽갈래|1394 장딴지근 가쪽갈래',
    'ankle-foot': '1405 아킬레스건',
}
for part, digits in [('첫', [3327,3322,3325,3326,3323]), ('중간', [3303,3306,3292,3304]), ('끝',[3198,3193,3196,3197,3194])]:
    for id, finger in zip(digits, ['엄지','검지','중지','약지','새끼손가락'][-len(digits):]):
        PAIRED['wrist-hand'] += f'|{id} {finger} {part}마디뼈'
for _, element, ko, kind, _ in SOURCE['SELECTION'][4:]:
    if kind == 'bone':
        PAIRED['ankle-foot'] += f'|{element[2:]} {ko.removeprefix("오른쪽 ")}'


EXTRA_PAIRS = {
    'neck': '1545 머리널판근|1592 앞목갈비근|1593 중간목갈비근|1594 뒤목갈비근',
    'shoulder': '1507 큰원근|1532 어깨올림근',
    'upper-arm': '1480 위팔세갈래근 안쪽갈래|1488 부리위팔근',
    'elbow': '1485 팔꿈치근|1487 위팔노근',
    'forearm': '1472 자쪽손목폄근(일부)|1490 긴노쪽손목폄근|1503 네모엎침근|1505 뒤침근|1473 자쪽손목굽힘근 위팔갈래|1518 자쪽손목굽힘근 자갈래',
    'wrist-hand': '1466 새끼벌림근|1483 짧은엄지벌림근|1501 엄지맞섬근',
    'chest': '1456 작은가슴근|1459 앞톱니근',
    'upper-back': '1536 큰마름근|1537 작은마름근',
    'lower-back': '1527 엉덩갈비근 허리부분',
    'hip': '1419 중간볼기근|1420 작은볼기근|1422 엉덩근|1428 궁둥구멍근|1431 큰허리근|1438 넙다리근막긴장근',
    'thigh': '1402 긴모음근|1403 큰모음근|1435 반막근|1436 반힘줄근|1441 중간넓은근|1444 넙다리두갈래근 짧은갈래',
    'knee': '1430 오금근',
    'calf': '1406 긴발가락폄근|1408 긴엄지폄근|1409 짧은종아리근|1410 긴종아리근|1414 긴발가락굽힘근|1415 긴엄지굽힘근(발)|1440 뒤정강근',
    'ankle-foot': '1390 새끼발가락벌림근|1400 엄지발가락벌림근|1413 짧은발가락굽힘근',
}
# Level labels match the motion catalog, not the generic English concept
# of FJ3211. Validate each level against the adjacent vertebrae.
DISCS = [
    ('FJ3204', 'T5–T6'), ('FJ3205', 'T6–T7'), ('FJ3206', 'T7–T8'),
    ('FJ3207', 'T8–T9'), ('FJ3208', 'T9–T10'),
    ('FJ3209', 'T10–T11'), ('FJ3210', 'T11–T12'), ('FJ3211', 'T12–L1'),
    ('FJ3212', 'L1–L2'), ('FJ3214', 'L2–L3'), ('FJ3215', 'L3–L4'),
    ('FJ3216', 'L4–L5'), ('FJ3217', 'L5–S1'),
]


# The reduced upper thoracic surfaces include self-intersections. Fit both
# faces to the neighbouring endplates, using the source disc's projected
# width. Per-level authored offsets, normals, radial scales and clearance
# in model mm are specific to the pinned 4.0 archive.
THORACIC_FITS = {
    'FJ3204': ('FJ3169', 'FJ3171', 2, (0.00215604, -0.11190275, 0.99371682), .59, .50),
    'FJ3205': ('FJ3171', 'FJ3173', 3, (-0.00477261, 0.02322393, 0.99971890), .54, .17),
    'FJ3206': ('FJ3173', 'FJ3174', 2, (-0.01090802, 0.10039319, 0.99488805), .69, .35),
    'FJ3207': ('FJ3174', 'FJ3175', 1, (-0.00914992, 0.20728288, 0.97823826), .74, .50),
    'FJ3208': ('FJ3175', 'FJ3154', 0, (0.02719586, 0.25353730, 0.96694324), .69, .35),
}


def fit_disc(raw, fit, read_mesh):
    upper, lower, shift, normal, scale, gap = fit
    # OBJ seams duplicate positions and would bias the center.
    unique = sorted(set(zip(raw[::3], raw[1::3], raw[2::3])))
    center = [math.fsum(axis) / len(unique) for axis in zip(*unique)]
    center[1] -= shift
    x, y, z = normal
    length = math.hypot(x, z)
    axes = [(z/length, 0, -x/length), (-x*y/length, length, -y*z/length), normal]

    def project(points):
        for i in range(0, len(points), 3):
            dx, dy, dz = (points[i+j]-center[j] for j in range(3))
            yield tuple(dx*a+dy*b+dz*c for a, b, c in axes)

    sides, rings = 42, 7
    outline = list(project(raw))
    rim = []
    for i in range(sides):
        angle = math.tau*i/sides
        u, v = math.cos(angle), math.sin(angle)
        widths = [u*a + v*b for a, b, _ in outline]
        radius = scale * (max(widths) - min(widths)) / 2
        rim.append((radius*u, radius*v))
    grid = [(0, 0)] + [(a*j/rings, b*j/rings) for j in range(1, rings+1) for a, b in rim]

    def endplate(bone, sign):
        mesh = read_mesh(bone)
        points = list(project(mesh['positions']))
        indices = mesh['indices']
        heights = [math.inf]*len(grid)
        for i in range(0, len(indices), 3):
            (a,b,c), (d,e,f), (g,h,j) = (points[k] for k in indices[i:i+3])
            det = (d-a)*(h-b) - (e-b)*(g-a)
            if abs(det) < 1e-10 or min(c*sign, f*sign, j*sign) > 23:
                continue
            for index, (u,v) in enumerate(grid):
                s = ((u-a)*(h-b)-(v-b)*(g-a))/det
                t = ((v-b)*(d-a)-(u-a)*(e-b))/det
                if s >= 0 and t >= 0 and s+t <= 1:
                    depth = sign*(c+s*(f-c)+t*(j-c))
                    if -5 <= depth <= 23:
                        heights[index] = min(heights[index], depth)
        if not all(map(math.isfinite, heights)):
            raise ValueError(f'Missing endplate at {bone}')
        return [sign*(depth-gap) for depth in heights]

    high, low = endplate(upper, 1), endplate(lower, -1)
    if min(a-b for a,b in zip(high, low)) < .5:
        raise ValueError(f'Insufficient space between {upper} and {lower}')
    positions = [center[k] + u*axes[0][k] + v*axes[1][k] + w*normal[k]
                 for face in (high, low) for (u,v),w in zip(grid, face) for k in range(3)]
    faces = []
    n = len(grid)
    for ring in range(rings):
        for i in range(sides):
            a = 1 + sides*ring + i
            b = 1 + sides*ring + (i+1)%sides
            top = [(a-sides,a,b),(a-sides,b,b-sides)] if ring else [(0,a,b)]
            for p,q,r in top:
                faces.extend((p,q,r,n+r,n+q,n+p))
            if ring == rings-1:
                faces.extend((a,n+a,b,b,n+a,n+b))
    return positions, faces


# Corrected neutral right flexor carpi ulnaris surfaces, in source mm.
# Mirroring the fitted mesh changes the winding. Keep the separate concept
# and element identifiers from each side's verified source header.
FITTED_FCU = {
    'FJ1473': 'fbedff8b4c0e1f52dfa7ea2c557c1777ff52440144021a5c1b21426b6c6068f0',
    'FJ1518': '02776105beaf5a0c0fc47ab36fb9f0a30bbc26a7acd1063a3d6f8cbbb24550f8',
}


def build(directory, *, additional=False):
    for name, digest in {**SOURCE['EXPECTED_TABLE_HASHES'], SOURCE['ARCHIVE']: SOURCE['EXPECTED_ARCHIVE_HASH']}.items():
        if SOURCE['sha256']((directory / name).read_bytes()) != digest:
            raise ValueError(name)
    with (directory / SOURCE['TABLES'][1]).open(encoding='utf-8') as fp:
        rows = list(csv.reader(fp, delimiter='\t'))[1:]
    by_name = {}
    for concept, name, element in rows:
        by_name.setdefault(name, []).append(element)
    payload = bytearray()
    nodes, meshes, views, accessors = [], [], [], []

    def append(values, fmt, count, shape, component, **extra):
        idx = len(views)
        data = struct.pack(f'<{len(values)}{fmt}', *values)
        views.append(dict(buffer=0, byteOffset=len(payload), byteLength=len(data)))
        payload.extend(data)
        accessors.append(dict(bufferView=idx, count=count, type=shape, componentType=component, **extra))
        return idx

    with zipfile.ZipFile(directory / SOURCE['ARCHIVE']) as z:
        paths = {Path(n).stem: n for n in z.namelist() if n.endswith('.obj')}

        def read_mesh(element):
            return SOURCE['parse_obj'](z.read(paths[element]).decode())

        def add(id, area, ko, side, layer):
            data = z.read(paths[id]).decode()
            header = data.splitlines()[:24]
            concept = next(line.split(' : ')[1] for line in header if line.startswith('# Concept ID : '))
            en, = [name for c, name, e in rows if c == concept and id == e]
            if (f'# File ID : {id}' not in header or '# Compatibility version : 4.0' not in header or
                    '# Bounds(mm):' not in data or (side and side not in en) or any(node['name'] == id for node in nodes)):
                raise ValueError((id, en, side))
            right = id.removesuffix('M')
            if right in FITTED_FCU:
                fitted = gzip.decompress((ROOT/'scripts/assets'/f'{right}.obj.gz').read_bytes())
                if SOURCE['sha256'](fitted) != FITTED_FCU[right]:
                    raise ValueError(f'Incorrect fitted surface for {right}')
                data = fitted.decode()
            parsed = SOURCE['parse_obj'](data)
            raw = parsed['positions']
            faces = parsed['indices']
            if right in FITTED_FCU and side == 'left':
                raw[::3] = [-x for x in raw[::3]]
                faces[1::3], faces[2::3] = faces[2::3], faces[1::3]
            if id in THORACIC_FITS:
                raw, faces = fit_disc(raw, THORACIC_FITS[id], read_mesh)
            if id == 'FJ1595':
                # The right sternocleidomastoid source includes 20 detached left-side faces.
                keep = [i for i in faces if raw[3*i] <= 4]
                if len(faces) - len(keep) != 60 or any(
                        len({raw[3*i] <= 4 for i in faces[j:j+3]}) != 1 for j in range(0,len(faces),3)):
                    raise ValueError('Unexpected sternocleidomastoid boundary')
                remap = {old: new for new, old in enumerate(sorted(set(keep)))}
                raw = [component for old in remap for component in raw[3*old:3*old+3]]
                faces = [remap[i] for i in keep]
            # OBJ millimetres, Z up -> glTF metres, Y up.
            vertices = [n / 1000 for i in range(0, len(raw), 3) for n in (raw[i], raw[i+2], -raw[i+1])]
            v = append(vertices, 'f', len(vertices)//3, 'VEC3', 5126,
                       min=[min(vertices[i::3]) for i in range(3)], max=[max(vertices[i::3]) for i in range(3)])
            f = append(faces, 'I', len(faces), 'SCALAR', 5125)
            nodes.append(dict(name=id, mesh=len(meshes), extras=dict(
                area=area, layer=layer, side=side, label=ko, concept=concept, en=en)))
            meshes.append(dict(primitives=[dict(attributes=dict(POSITION=v), indices=f)]))
            return en

        if additional:
            for area, items in EXTRA_PAIRS.items():
                for item in items.split('|'):
                    number, label = item.split(' ', 1)
                    right = 'FJ' + number
                    en = add(right, area, label, 'right', 'muscle')
                    left_name = en.replace('right', 'left')
                    if right == 'FJ1472':
                        # The ECU has two files per side. The motion uses only 1472.
                        if (set(by_name[en]) != {'FJ1472','FJ1517'} or
                                set(by_name[left_name]) != {'FJ1472M','FJ1517M'}):
                            raise ValueError('Unexpected extensor carpi ulnaris source')
                        left = 'FJ1472M'
                    else:
                        source, = by_name[en]
                        left, = by_name[left_name]
                        if right != source:
                            raise ValueError(right)
                    if add(left, area, label, 'left', 'muscle') != left_name:
                        raise ValueError(left)
            for element, level in DISCS:
                area = 'upper-back' if level.startswith('T') else 'lower-back'
                if not add(element, area, '척추사이원반 ' + level, '', 'disc').startswith('intervertebral disk'):
                    raise ValueError(element)
        else:
            for groups in [CENTRAL, PAIRED]:
                for area, items in groups.items():
                    for item in items.split('|'):
                        number, label = item.split(' ', 1)
                        layer = ('band' if number in ('1471','1405') else 'muscle' if int(number) < 2000 else 'bone')
                        if groups is CENTRAL:
                            add('FJ'+number, area, label, '', layer)
                        else:
                            en = add('FJ'+number, area, label, 'right', layer)
                            left, = by_name[en.replace('right', 'left')]
                            add(left, area, label, 'left', layer)
    meta = SOURCE['encode_json'](dict(
        asset=dict(version='2.0', copyright=CREDIT), scene=0, scenes=[dict(nodes=list(range(len(nodes))))],
        nodes=nodes, meshes=meshes, buffers=[dict(byteLength=len(payload))], bufferViews=views, accessors=accessors))
    meta += b' ' * (-len(meta) % 4)
    return (struct.pack('<4sIII4s', b'glTF', 2, 28+len(meta)+len(payload), len(meta), b'JSON') +
            meta + struct.pack('<I4s',len(payload),b'BIN\0') + payload)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-dir', type=Path, required=True)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--additional', action='store_true', help='Build the additional muscle and disc surfaces')
    args = parser.parse_args()
    result = build(args.source_dir, additional=args.additional)
    name = 'body-extra.glb' if args.additional else 'body.glb'
    output = args.output or ROOT/'apps/web/public/anatomy'/name
    output.write_bytes(result)
    print(len(result), SOURCE['sha256'](result))
