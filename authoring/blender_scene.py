"""Run with Blender --background --factory-startup --disable-autoexec --python.

Build imports an editable annotation source, not a completed rig. Capture retains
the saved .blend as the deformation source and exports engine-independent
annotations plus evaluated key-pose geometry for review. No release command is
provided. Do not use a generated draft as a reviewed exercise clip.
"""
import argparse
from copy import deepcopy
import hashlib
import json
import math
from pathlib import Path
import shutil
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from authoring.contract import DEFAULT_ASSET, digest, inspection, read_bundle, reconcile, validate
import bpy
from mathutils import Quaternion

SCALE = 0.001  # source mm to Blender/glTF meters, both Z-up in Blender
TEXT_NAME = 'ANATOMY_DRAFT.json'


def write_new(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('x') as handle:
        json.dump(value, handle, ensure_ascii=False, indent=2, allow_nan=False)


def collection(name):
    result = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(result)
    return result


def record_object(name, record, target, parent=None):
    obj = bpy.data.objects.new(name, None)
    target.objects.link(obj)
    obj.parent = parent
    obj.empty_display_type = 'PLAIN_AXES'
    obj.empty_display_size = 0.012
    for key in ('state', 'author', 'evidence', 'method', 'motionRule', 'preservationRule', 'intervalRule'):
        if key in record:
            obj[key] = record[key]
    obj['annotation_id'] = record['id']
    return obj


def set_frame(obj, frame):
    obj['frame_defined'] = frame is not None
    obj.rotation_mode = 'QUATERNION'
    if frame is not None:
        obj.location = [v * SCALE for v in frame['position']]
        obj.rotation_quaternion = Quaternion(frame['quaternion'])  # WXYZ


def get_frame(obj):
    if not obj.get('frame_defined', False):
        return None
    if obj.constraints or obj.animation_data:
        raise ValueError(f'Annotation frames must be static: {obj.name}')
    matrix = obj.matrix_local
    position, rotation, scale = matrix.decompose()
    from mathutils import Matrix
    rigid = Matrix.LocRotScale(position, rotation, None)
    if any(abs(matrix[i][j] - rigid[i][j]) > 1e-6 for i in range(4) for j in range(4)):
        raise ValueError(f'Annotation frames must have rigid unit-scale transforms: {obj.name}')
    return {'position': [float(x / SCALE) for x in position],
            'quaternion': [float(x) for x in rotation.normalized()]}


def build(project, asset_dir, output):
    validate(project, asset_dir)
    if not bpy.app.background:
        raise ValueError('Build requires a separate background process')
    # Rebuilding annotations cannot reconstruct a rig from its file fingerprint.
    annotation_project = deepcopy(project)
    annotation_project['rig'] = None
    project = reconcile(project, annotation_project)
    if Path(output).exists():
        raise ValueError('Refusing to replace an existing .blend; choose a new output')
    if bpy.data.filepath:
        raise ValueError('Build requires a factory-startup session, not an open user file')
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    meshes_collection = collection('01_SOURCE_STRUCTURES')
    regions_collection = collection('02_REGION_RECORDS')
    joints_collection = collection('03_PAIRED_JOINT_FRAMES')
    links_collection = collection('04_ATTACHMENT_BOUNDARY_RULES')
    contacts_collection = collection('05_CONTACT_PROXIES')
    manifest, data, _ = read_bundle(asset_dir)
    colors = {'bone': (0.72, 0.67, 0.52, 1), 'muscle': (0.48, 0.16, 0.12, 1), 'tendon': (0.75, 0.60, 0.25, 1)}
    for structure in manifest['structures']:
        sid = structure['id']
        positions, indices = data[sid]['positions'], data[sid]['indices']
        mesh = bpy.data.meshes.new(sid)
        mesh.from_pydata([tuple(x * SCALE for x in positions[i:i+3]) for i in range(0, len(positions), 3)], [],
                         [indices[i:i+3] for i in range(0, len(indices), 3)])
        mesh.update()
        obj = bpy.data.objects.new(sid, mesh)
        meshes_collection.objects.link(obj)
        obj['source_id'] = sid
        obj['source_mesh_sha256'] = structure['sha256']
        obj['anatomical_name'] = structure['name']['ko'] + ' / ' + structure['name']['en']
        material = bpy.data.materials.new(sid + '_material')
        material.diffuse_color = colors[structure['kind']]
        obj.data.materials.append(material)
    for region in project['regions']:
        obj = bpy.data.objects[region['structure']]
        group = obj.vertex_groups.new(name=region['id'])
        if region['vertices']:
            group.add(region['vertices'], 1, 'REPLACE')
        record = record_object('region::' + region['id'], region, regions_collection)
        record['structure'] = region['structure']
        record.hide_set(True)  # metadata; its origin is NOT an anatomical landmark
    for joint in project['joints']:
        meta = record_object('joint::' + joint['id'], joint, joints_collection)
        meta.hide_set(True)
        for side, structure in [('parent', joint['parent']), ('child', joint['child'])]:
            obj = record_object(f"frame::{joint['id']}::{side}", {'id': joint['id']}, joints_collection, bpy.data.objects[structure])
            set_frame(obj, joint[side + 'Frame'])
            obj['frame_note'] = 'Unassigned until frame_defined is explicitly enabled; not a bounds-derived axis.'
            obj.hide_set(joint[side + 'Frame'] is None)
    for link in project['links']:
        obj = record_object('link::' + link['id'], link, links_collection)
        obj.hide_set(True)
    ground = record_object('GROUND_FRAME', {'id': 'ground'}, contacts_collection)
    set_frame(ground, project.get('groundFrame'))
    ground.hide_set(project.get('groundFrame') is None)
    for contact in project['contacts']:
        mesh = bpy.data.meshes.new('proxy::' + contact['id'])
        mesh.from_pydata([[x * SCALE for x in p] for p in contact['points']], [], contact['triangles'])
        mesh.update()
        obj = bpy.data.objects.new('contact::' + contact['id'], mesh)
        contacts_collection.objects.link(obj)
        obj.parent = bpy.data.objects[contact['structure']]
        for key in ('state', 'author', 'evidence', 'intervalRule'):
            obj[key] = contact[key]
        obj['proxy_note'] = 'Authored plantar approximation, not source skin or bone-ground contact.'
        obj.display_type = 'WIRE'
    text = bpy.data.texts.new(TEXT_NAME)
    text.write(json.dumps(project, ensure_ascii=False, indent=2))
    instructions = bpy.data.texts.new('READ_ME')
    instructions.write('ANATOMY AUTHORING DRAFT — NOT A REVIEWED CLIP\n'
                       'Meshes retain source IDs and topology. Units: meters in Blender, mm in JSON.\n'
                       'Select a source mesh and edit its named vertex groups for attachment/joint regions.\n'
                       'Edit state/author/evidence on matching region:: records in Object Custom Properties.\n'
                       'Paired frame:: empties are local to their own structure. Unhide, place/orient, then enable frame_defined.\n'
                       'Contact meshes start empty: author plantar proxies and interval rules. Do not use bone minimum Z as ground.\n'
                       'Save the .blend before capture. Author deformation with armatures and corrective shape keys.\n'
                       'Do not change base topology/vertices: create a separately versioned source if correction is needed.\n'
                       'No source axis, weight, or review is auto-generated. No runtime release is permitted by this tool.\n')
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1
    scene.render.fps = project['clip']['fps']
    scene.frame_start, scene.frame_end = project['clip']['startFrame'], project['clip']['endFrame']
    for pose in project['clip']['keyPoses']:
        scene.timeline_markers.new(pose['id'], frame=pose['frame'])
    scene.frame_set(scene.frame_start)
    Path(output).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(output).resolve()))


def capture(asset_dir, output_dir, review_draft=None):
    output_dir = Path(output_dir)
    if output_dir.exists():
        raise ValueError('Capture requires a new output directory; existing evidence is preserved')
    if not bpy.data.filepath:
        raise ValueError('Save the source .blend before capture')
    if not bpy.app.background:
        raise ValueError('Capture requires a separate background process; save the editing session first')
    # Blender can mark a freshly loaded file dirty during script initialization.
    # Always evaluate the disk snapshot in this disposable background process.
    bpy.ops.wm.open_mainfile(filepath=bpy.data.filepath, load_ui=False, use_scripts=False)
    if bpy.data.libraries or bpy.data.cache_files:
        raise ValueError('Capture requires a self-contained source without linked libraries or external caches')
    previous = json.loads(bpy.data.texts[TEXT_NAME].as_string())
    validate(previous, asset_dir)
    project = deepcopy(previous)
    manifest, source, _ = read_bundle(asset_dir)
    for structure in manifest['structures']:
        sid = structure['id']
        obj = bpy.data.objects.get(sid)
        if obj is None or obj.type != 'MESH' or obj.get('source_mesh_sha256') != structure['sha256']:
            raise ValueError(f'Missing or changed source object: {sid}')
        expected = source[sid]
        actual_indices = [i for p in obj.data.polygons for i in p.vertices]
        if actual_indices != expected['indices'] or any(len(p.vertices) != 3 for p in obj.data.polygons):
            raise ValueError(f'Topology changed; explicit source remapping required: {sid}')
        # Float32 Blender coordinates incur conversion rounding; 0.001 mm is an
        # interchange precision check, NOT an anatomical acceptance tolerance.
        if len(obj.data.vertices) * 3 != len(expected['positions']) or any(not math.isfinite(v.co[axis]) or abs(v.co[axis] / SCALE - expected['positions'][v.index*3+axis]) > 0.001 for v in obj.data.vertices for axis in range(3)):
            raise ValueError(f'Base geometry changed; version the source before capture: {sid}')
    for category, prefix in [('regions', 'region::'), ('joints', 'joint::'), ('links', 'link::'), ('contacts', 'contact::')]:
        for record in project[category]:
            obj = bpy.data.objects[prefix + record['id']]
            for field in ('state', 'author', 'evidence', 'method', 'motionRule', 'preservationRule', 'intervalRule'):
                if field in record:
                    record[field] = obj.get(field, record[field])
            if category == 'regions':
                mesh_obj = bpy.data.objects[record['structure']]
                group = mesh_obj.vertex_groups.get(record['id'])
                if group is None:
                    raise ValueError(f"Missing region group: {record['id']}")
                record['vertices'] = [v.index for v in mesh_obj.data.vertices if any(g.group == group.index and g.weight > 0.5 for g in v.groups)]
            elif category == 'joints':
                for side in ('parent', 'child'):
                    frame_obj = bpy.data.objects[f"frame::{record['id']}::{side}"]
                    if frame_obj.parent != bpy.data.objects[record[side]]:
                        raise ValueError(f"Changed frame parent: {record['id']} {side}")
                    record[side + 'Frame'] = get_frame(frame_obj)
            elif category == 'contacts':
                if obj.parent != bpy.data.objects[record['structure']]:
                    raise ValueError(f"Changed contact parent: {record['id']}")
                if obj.constraints or obj.animation_data or obj.modifiers or obj.data.shape_keys:
                    raise ValueError(f"Contact annotations must be static base meshes: {record['id']}")
                obj.data.calc_loop_triangles()
                record['points'] = [[float(x / SCALE) for x in obj.matrix_local @ v.co] for v in obj.data.vertices]
                record['triangles'] = [list(tri.vertices) for tri in obj.data.loop_triangles]
    ground = bpy.data.objects['GROUND_FRAME']
    if ground.parent:
        raise ValueError('Ground frame must be independent of anatomy')
    project['groundFrame'] = get_frame(ground)
    if bpy.context.scene.render.fps_base != 1:
        raise ValueError('Fractional FPS is not supported by this draft contract')
    project['clip']['fps'] = bpy.context.scene.render.fps
    project['clip']['startFrame'] = bpy.context.scene.frame_start
    project['clip']['endFrame'] = bpy.context.scene.frame_end
    project['clip']['keyPoses'] = [{'id': p['id'], 'frame': bpy.context.scene.timeline_markers[p['id']].frame} for p in project['clip']['keyPoses']]
    source_file = Path(bpy.data.filepath)
    project['rig'] = {'sourceBlendSha256': hashlib.sha256(source_file.read_bytes()).hexdigest(),
                      'blenderVersion': bpy.app.version_string,
                      'note': 'Editable source fingerprint, not rig/content approval'}
    if review_draft is not None:
        previous = json.loads(Path(review_draft).read_text())
        validate(previous, asset_dir)
        if previous.get('projectId') != project.get('projectId'):
            raise ValueError('Review draft belongs to a different project')
    validate(project, asset_dir)
    # Capture evaluated world-space surfaces. Modifier/shape-key results are
    # included, but unsupported topology changes are rejected, not ignored.
    poses = []
    start_frame = bpy.context.scene.frame_current
    try:
        for pose in project['clip']['keyPoses']:
            bpy.context.scene.frame_set(pose['frame'])
            graph = bpy.context.evaluated_depsgraph_get()
            packet = {}
            for sid in source:
                evaluated = bpy.data.objects[sid].evaluated_get(graph)
                mesh = evaluated.to_mesh()
                try:
                    if len(mesh.vertices) * 3 != len(source[sid]['positions']) or [i for p in mesh.polygons for i in p.vertices] != source[sid]['indices']:
                        raise ValueError(f'Evaluated topology differs: {sid}')
                    packet[sid] = [float(c / SCALE) for v in mesh.vertices for c in evaluated.matrix_world @ v.co]
                    if not all(math.isfinite(c) for c in packet[sid]):
                        raise ValueError(f'Non-finite evaluated geometry: {sid}')
                finally:
                    evaluated.to_mesh_clear()
            poses.append({**pose, 'positionsMm': packet})
    finally:
        bpy.context.scene.frame_set(start_frame)
    project['rig']['sampledGeometrySha256'] = digest(poses)
    project['reviews'] = deepcopy(previous['reviews'])
    project = reconcile(previous, project)
    report = inspection(project, asset_dir)
    report['sampledKeyPoses'] = len(poses)
    report['motionObservedAtKeyPoses'] = any(p['positionsMm'] != poses[0]['positionsMm'] for p in poses[1:])
    report['continuousMotionChecked'] = False
    report['exportParityChecked'] = False
    report['physicalDevicesChecked'] = []
    packets = {'draft.json': project, 'inspection.json': report,
               'keyposes.json': {'units': 'mm', 'upAxis': 'Z', 'contentHash': report['contentHash'], 'poses': poses}}
    # Validate serialization before creating any output; publish the whole packet.
    encoded = {name: json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) for name, value in packets.items()}
    output_dir.parent.mkdir(parents=True, exist_ok=True)
    temporary = Path(tempfile.mkdtemp(prefix='.capture-', dir=output_dir.parent))
    try:
        for name, value in encoded.items():
            (temporary / name).write_text(value)
        if output_dir.exists():
            raise ValueError('Capture output already exists')
        temporary.rename(output_dir)
    finally:
        if temporary.exists():
            shutil.rmtree(temporary)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['build', 'capture'])
    parser.add_argument('--project', type=Path)
    parser.add_argument('--asset-dir', type=Path, default=DEFAULT_ASSET)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--review-draft', type=Path, help='Prior captured JSON containing external review records')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.mode == 'build':
        if args.project is None:
            parser.error('--project is required for build')
        build(json.loads(args.project.read_text()), args.asset_dir, args.output)
    else:
        report = capture(args.asset_dir, args.output, args.review_draft)
        print(json.dumps({k: v for k, v in report.items() if k != 'annotationBlockers'}, indent=2))


if __name__ == '__main__':
    main()
