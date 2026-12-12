"""Build the educational body map from the pinned BodyParts3D archive."""
import argparse
import csv
import json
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
    'forearm': '1472 자쪽손목폄근(일부)|1490 긴노쪽손목폄근|1503 네모엎침근|1505 뒤침근',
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
# of FJ3211. Validate all eight against the adjacent vertebrae.
DISCS = [
    ('FJ3209', 'T10–T11'), ('FJ3210', 'T11–T12'), ('FJ3211', 'T12–L1'),
    ('FJ3212', 'L1–L2'), ('FJ3214', 'L2–L3'), ('FJ3215', 'L3–L4'),
    ('FJ3216', 'L4–L5'), ('FJ3217', 'L5–S1'),
]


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

        def add(id, area, ko, side, layer):
            data = z.read(paths[id]).decode()
            header = data.splitlines()[:24]
            concept = next(line.split(' : ')[1] for line in header if line.startswith('# Concept ID : '))
            en, = [name for c, name, e in rows if c == concept and id == e]
            if (f'# File ID : {id}' not in header or '# Compatibility version : 4.0' not in header or
                    '# Bounds(mm):' not in data or (side and side not in en) or any(node['name'] == id for node in nodes)):
                raise ValueError((id, en, side))
            parsed = SOURCE['parse_obj'](data)
            raw = parsed['positions']
            faces = parsed['indices']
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
