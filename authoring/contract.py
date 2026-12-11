"""Draft annotation contract. Validation is not anatomical approval.

All geometry/annotations use source millimeters and Z-up. Blender uses meters;
the adapter performs that explicit conversion. Vertex membership is tied to the
exact distributed mesh hash, never just to a structure's display name.
"""
from copy import deepcopy
import hashlib
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ASSET = ROOT / 'apps/web/public/anatomy'
STATES = {'unassigned', 'candidate', 'authored', 'blocked', 'stale'}


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'),
                                     allow_nan=False).encode()).hexdigest()


def read_bundle(directory=DEFAULT_ASSET):
    directory = Path(directory)
    raw = (directory / 'manifest.json').read_bytes()
    manifest = json.loads(raw)
    if manifest['coordinates']['units'] != 'mm' or manifest['coordinates']['upAxis'] != 'Z':
        raise ValueError('Unsupported source coordinate system')
    meshes = {}
    for structure in manifest['structures']:
        path = (directory / structure['mesh']).resolve()
        if not path.is_relative_to(directory.resolve()):
            raise ValueError('Mesh path escapes asset directory')
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != structure['sha256']:
            raise ValueError(f"Source mesh hash mismatch: {structure['id']}")
        meshes[structure['id']] = json.loads(data)
    return manifest, meshes, hashlib.sha256(raw).hexdigest()


def new_project(directory=DEFAULT_ASSET):
    manifest, _, manifest_hash = read_bundle(directory)
    regions, joints, links = [], [], []

    def region(name, structure, purpose):
        regions.append({'id': name, 'structure': structure, 'purpose': purpose,
                        'vertices': [], 'state': 'unassigned', 'author': '',
                        'evidence': '', 'method': 'unassigned'})
        return name

    def joint(name, parent, child):
        joints.append({'id': name, 'parent': parent, 'child': child,
                       'regions': [region(name + '.parent', parent, 'joint_surface'),
                                   region(name + '.child', child, 'joint_surface')],
                       'parentFrame': None, 'childFrame': None, 'motionRule': '',
                       'state': 'unassigned', 'author': '', 'evidence': ''})

    for item in [('knee', 'FJ3365', 'FJ3387'), ('tibiofibular', 'FJ3387', 'FJ3366'),
                 ('patella', 'FJ3365', 'FJ3381'), ('ankle', 'FJ3387', 'FJ3385'),
                 ('subtalar', 'FJ3385', 'FJ3360'), ('talonavicular', 'FJ3385', 'FJ3308'),
                 ('calcaneocuboid', 'FJ3360', 'FJ3364'),
                 ('navicular_cuneiform1', 'FJ3308', 'FJ3377'),
                 ('navicular_cuneiform2', 'FJ3308', 'FJ3370'),
                 ('navicular_cuneiform3', 'FJ3308', 'FJ3373')]:
        joint(*item)
    metas = ['FJ3351', 'FJ3353', 'FJ3355', 'FJ3357', 'FJ3359']
    tarsals = ['FJ3377', 'FJ3370', 'FJ3373', 'FJ3364', 'FJ3364']
    toes = [['FJ3310', 'FJ3192'], ['FJ3319', 'FJ3300', 'FJ3189'],
            ['FJ3320', 'FJ3301', 'FJ3190'], ['FJ3321', 'FJ3302', 'FJ3191'],
            ['FJ3324', 'FJ3305', 'FJ3195']]
    for i, (meta, tarsal, toe) in enumerate(zip(metas, tarsals, toes), 1):
        joint(f'tmt{i}', tarsal, meta)
        joint(f'mtp{i}', meta, toe[0])
        for j, (a, b) in enumerate(zip(toe, toe[1:]), 1):
            joint(f'ip{i}_{j}', a, b)
    for name, a, b, kind in [
        ('gastrocnemius_medial_origin', 'FJ1397', 'FJ3365', 'bone_attachment'),
        ('gastrocnemius_lateral_origin', 'FJ1394', 'FJ3365', 'bone_attachment'),
        ('soleus_tibial_origin', 'FJ1437', 'FJ3387', 'bone_attachment'),
        ('soleus_fibular_origin', 'FJ1437', 'FJ3366', 'bone_attachment'),
        ('achilles_calcaneal_insertion', 'FJ1405', 'FJ3360', 'bone_attachment'),
        ('gastrocnemius_medial_tendon', 'FJ1397', 'FJ1405', 'muscle_tendon_interface'),
        ('gastrocnemius_lateral_tendon', 'FJ1394', 'FJ1405', 'muscle_tendon_interface'),
        ('soleus_tendon', 'FJ1437', 'FJ1405', 'muscle_tendon_interface'),
    ]:
        links.append({'id': name, 'regions': [region(name + '.a', a, kind), region(name + '.b', b, kind)],
                      'preservationRule': '', 'state': 'unassigned', 'author': '', 'evidence': ''})
    return {
        'schemaVersion': 1, 'projectId': 'right-heel-raise-authoring',
        'source': {'assetVersion': manifest['assetVersion'], 'manifestSha256': manifest_hash,
                   'meshes': {s['id']: s['sha256'] for s in manifest['structures']}},
        'coordinates': {'units': 'mm', 'upAxis': 'Z'}, 'groundFrame': None,
        'conditions': {'description': '양발 지지·무릎 편 뒤꿈치 들기. 오른쪽 구조만 표시.',
                       'omissions': '피부·연골·인대·반대쪽 다리·몸통 미포함. 가자미근 건성 활 처리 미작성.'},
        'regions': regions, 'joints': joints, 'links': links,
        'contacts': [{'id': name, 'structure': structure, 'points': [], 'triangles': [],
                      'intervalRule': '', 'state': 'unassigned', 'author': '', 'evidence': ''}
                     for name, structure in [('heel', 'FJ3360'), ('forefoot', 'FJ3351'), ('toes', 'FJ3310')]],
        'clip': {'fps': 30, 'startFrame': 1, 'endFrame': 241,
                 'keyPoses': [{'id': name, 'frame': frame} for name, frame in
                              [('start', 1), ('rise_mid', 61), ('top_arrival', 91),
                               ('hold', 106), ('lower_mid', 166), ('end', 241)]],
                 'state': 'unassigned', 'author': '', 'evidence': ''},
        'rig': None, 'reviews': [],
    }


def content_hash(project):
    return digest({key: value for key, value in project.items() if key != 'reviews'})


def validate(project, directory=DEFAULT_ASSET):
    """Reject corrupt references; incomplete draft fields remain editable."""
    if not isinstance(project, dict):
        raise ValueError('Draft must be an object')
    manifest, meshes, source_hash = read_bundle(directory)
    expected = {s['id']: s['sha256'] for s in manifest['structures']}
    if project.get('schemaVersion') != 1 or project.get('coordinates') != {'units': 'mm', 'upAxis': 'Z'}:
        raise ValueError('Unsupported authoring schema or coordinates')
    if project.get('source') != {'assetVersion': manifest['assetVersion'], 'manifestSha256': source_hash, 'meshes': expected}:
        raise ValueError('Source changed: explicit remapping and review are required')
    # These records define the minimum required relationships, not an accepted rig.
    template = new_project(directory)
    for category in ('regions', 'joints', 'links', 'contacts'):
        records = project.get(category)
        if not isinstance(records, list) or any(not isinstance(x, dict) for x in records):
            raise ValueError(f'Invalid {category}')
        ids = [record.get('id') for record in records]
        required_ids = {x['id'] for x in template[category]}
        if any(not isinstance(i, str) for i in ids) or len(ids) != len(set(ids)) or (not required_ids <= set(ids) if category == 'contacts' else set(ids) != required_ids):
            raise ValueError(f'Missing, duplicate, or unknown {category} IDs')
        for record in records:
            if not isinstance(record.get('state'), str) or record['state'] not in STATES or not all(isinstance(record.get(k), str) for k in ('author', 'evidence')):
                raise ValueError(f"Invalid annotation state: {record['id']}")
            base = next((x for x in template[category] if x['id'] == record['id']), None)
            if base is None:  # Additional plantar proxies for independently moving rays/toes.
                if not re.fullmatch(r'[a-z][a-z0-9_]{0,39}', record['id']) or record.get('structure') not in {s['id'] for s in manifest['structures'] if s['kind'] == 'bone'}:
                    raise ValueError('Additional contacts require a short ID and a source bone')
                base = {}
            for field in ('structure', 'parent', 'child', 'regions', 'purpose'):
                if field in base and record.get(field) != base[field]:
                    raise ValueError(f"Changed anatomical reference: {record['id']}.{field}")
    for region in project['regions']:
        if not isinstance(region.get('method'), str):
            raise ValueError('Region method must be explicit text')
        indices = region.get('vertices')
        count = len(meshes[region['structure']]['positions']) // 3
        if not isinstance(indices, list) or any(type(i) is not int or i < 0 or i >= count for i in indices) or len(indices) != len(set(indices)):
            raise ValueError(f"Invalid vertex membership: {region['id']}")
    def vector(value, length):
        return isinstance(value, list) and len(value) == length and all(type(n) in (int, float) and math.isfinite(n) for n in value)
    ground = project.get('groundFrame')
    if ground is not None and (not isinstance(ground, dict) or not vector(ground.get('position'), 3) or not vector(ground.get('quaternion'), 4) or abs(sum(n*n for n in ground['quaternion']) - 1) > 1e-5):
        raise ValueError('Invalid ground frame')
    for joint in project['joints']:
        for field in ('parentFrame', 'childFrame'):
            frame = joint.get(field)
            if frame is not None and (not isinstance(frame, dict) or not vector(frame.get('position'), 3) or not vector(frame.get('quaternion'), 4) or abs(sum(n*n for n in frame['quaternion']) - 1) > 1e-5):
                raise ValueError(f"Invalid frame: {joint['id']}.{field}")
        if not isinstance(joint.get('motionRule'), str):
            raise ValueError('Joint motion rule must be explicit text')
    for contact in project['contacts']:
        points, faces = contact.get('points'), contact.get('triangles')
        if not isinstance(points, list) or not all(vector(p, 3) for p in points) or not isinstance(faces, list) or any(not isinstance(f, list) or len(f) != 3 or any(type(i) is not int or i < 0 or i >= len(points) for i in f) or len(set(f)) != 3 for f in faces):
            raise ValueError(f"Invalid contact proxy: {contact['id']}")
        if not isinstance(contact.get('intervalRule'), str):
            raise ValueError('Contact intervals must be explicit text')
    clip = project.get('clip', {})
    if not isinstance(clip, dict) or any(type(clip.get(k)) is not int for k in ('fps', 'startFrame', 'endFrame')) or not 1 <= clip['fps'] <= 240 or not 0 <= clip['startFrame'] < clip['endFrame'] <= 100000:
        raise ValueError('Invalid clip range')
    poses = clip.get('keyPoses', [])
    required = ['start', 'rise_mid', 'top_arrival', 'hold', 'lower_mid', 'end']
    if not isinstance(poses, list) or any(not isinstance(p, dict) for p in poses) or [p.get('id') for p in poses] != required or any(type(p.get('frame')) is not int for p in poses):
        raise ValueError('Missing key poses')
    frames = [p['frame'] for p in poses]
    if frames != sorted(set(frames)) or frames[0] != clip['startFrame'] or frames[-1] != clip['endFrame']:
        raise ValueError('Key poses must cover the clip in order')
    if not isinstance(project.get('reviews'), list) or any(not isinstance(r, dict) for r in project['reviews']):
        raise ValueError('Reviews must be a list')
    for link in project['links']:
        if not isinstance(link.get('preservationRule'), str):
            raise ValueError('Boundary preservation rule must be explicit text')
    if not isinstance(clip.get('state'), str) or clip['state'] not in STATES or not all(isinstance(clip.get(k), str) for k in ('author', 'evidence')):
        raise ValueError('Invalid clip provenance')
    digest(project)  # refuse NaN in any extension fields


def inspection(project, directory=DEFAULT_ASSET):
    validate(project, directory)
    _, meshes, _ = read_bundle(directory)
    blockers = []
    if project.get('groundFrame') is None:
        blockers.append('groundFrame: no authored ground reference')
    for category in ('regions', 'joints', 'links', 'contacts'):
        for item in project[category]:
            if item['state'] != 'authored' or not item['author'].strip() or not item['evidence'].strip():
                blockers.append(f"{category}/{item['id']}: authored provenance missing")
            if category == 'regions':
                selected = set(item['vertices'])
                triangles = meshes[item['structure']]['indices']
                if not any(set(triangles[i:i+3]) <= selected for i in range(0, len(triangles), 3)):
                    blockers.append(f"regions/{item['id']}: connected surface triangle missing")
            if category == 'joints' and (item['parentFrame'] is None or item['childFrame'] is None or not item['motionRule'].strip()):
                blockers.append(f"joints/{item['id']}: paired frames or motion rule missing")
            if category == 'links' and not item.get('preservationRule', '').strip():
                blockers.append(f"links/{item['id']}: boundary preservation rule missing")
            if category == 'contacts' and (not item['triangles'] or not item['intervalRule'].strip()):
                blockers.append(f"contacts/{item['id']}: contact surface or interval rule missing")
    if not project.get('rig'):
        blockers.append('rig: no authored deformation/rig evidence')
    clip = project['clip']
    if clip['state'] != 'authored' or not clip['author'].strip() or not clip['evidence'].strip():
        blockers.append('clip: authored provenance missing')
    current = content_hash(project)
    stale = [r.get('id', '<unnamed>') for r in project['reviews'] if r.get('contentHash') != current]
    return {'contentHash': current, 'annotationBlockers': blockers, 'staleReviews': stale,
            'releaseAllowed': False,
            'releaseReason': 'This authoring interchange cannot release a clip. Continuous motion, attachment/contact, export parity, and device gates remain separate.'}


def reconcile(previous, updated):
    """Preserve historical reviews while marking changed content as stale."""
    result = deepcopy(updated)
    if content_hash(previous) != content_hash(updated):
        result['reviews'] = [{**review, 'status': 'stale'} for review in previous.get('reviews', [])]
    return result
