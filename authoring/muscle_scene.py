"""Blender 4.5 background entry point for author-muscles.mjs."""

import json
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from muscle_glb import COLORS, CREDIT, fit, write_glb


def z_up(xyz):
    return xyz[..., [0, 2, 1]] * [1, -1, 1]


def linear(owner):
    for curve in owner.animation_data.action.fcurves:
        for key in curve.keyframe_points:
            key.interpolation = 'LINEAR'


def animate_bone(obj, poses):
    obj.rotation_mode = 'QUATERNION'
    previous = None
    for frame, pose in enumerate(poses, 1):
        obj.location = z_up(pose[:3])
        q = Quaternion([pose[6], *z_up(pose[3:6])])
        if previous is not None and q.dot(previous) < 0:
            q.negate()
        obj.rotation_quaternion = previous = q
        obj.keyframe_insert('location', frame=frame)
        obj.keyframe_insert('rotation_quaternion', frame=frame)
    linear(obj)


def animate_muscle(obj, part, poses, progress):
    def add(name, weights, delta=None):
        key = obj.shape_key_add(name=name, from_mix=False)
        if delta is not None:
            key.slider_min = -1
            key.data.foreach_set('co', z_up(poses[0] + delta).astype('f').ravel())
            key.lock_shape = True
        for frame, value in enumerate(weights, 1):
            key.value = float(value)
            key.keyframe_insert('value', frame=frame)

    obj.shape_key_add(name="Basis").lock_shape = True
    targets, weights = fit(poses)
    for i, delta in enumerate(targets):
        add(f"Motion.{i+1:02}", weights[:, i], delta)
    for name, v in part["pins"].items():
        obj.vertex_groups.new(name="Anchor." + name).add(v, 1, 'REPLACE')
    if "layout" in part:
        layout = part["layout"]
        count = layout["count"]
        ranges = [("Trunk", 0, layout["throat"]+1), ("Fold", layout["throat"]+1, layout["fold"]+1),
                  ("Arm", layout["fold"]+1, layout["junction"]), ("Tendon", layout["junction"], layout["endRow"]+1)]
        for name, start, end in ranges:
            obj.vertex_groups.new(name=name).add(list(range(start*count, end*count)), 1, 'REPLACE')
    obj.shape_key_add(name="Edit.All", from_mix=False).value = 1
    obj.active_shape_key_index = len(obj.data.shape_keys.key_blocks) - 1
    add("Edit.Hang", 1 - progress)
    add("Edit.Mid", 4 * progress * (1 - progress))
    add("Edit.Top", progress)
    linear(obj.data.shape_keys)


def corrections(data):
    scene = bpy.context.scene
    if scene.get("geometry_signature") != data["geometrySignature"]:
        raise ValueError("Incompatible mesh version")
    edits = {}
    for part in data["nodes"]:
        if "pins" not in part:
            continue
        name = part["id"]
        obj = scene.objects[name]
        vertices(obj.data, part)
        keys = obj.data.shape_keys.key_blocks

        def coords(key):
            arr = np.empty((part["n"], 3), dtype='f')
            key.data.foreach_get('co', arr.ravel())
            return arr

        base = coords(keys["Basis"])
        # UV/normal splits in the atlas may duplicate a single surface point.
        rest = np.array(part["positions"]).reshape(-1, 3)
        _, first, inverse = np.unique(rest, axis=0, return_index=True, return_inverse=True)
        twin = first[inverse.ravel()]
        edits[name] = {}
        for label in ("Edit.All", "Edit.Hang", "Edit.Mid", "Edit.Top"):
            key = keys[label]
            if key.mute or key.relative_key != keys["Basis"] or key.vertex_group:
                raise ValueError("Restore shared correction settings " + label)
            delta = coords(key) - base
            split = np.flatnonzero(np.linalg.norm(delta - delta[twin], axis=1) > 1e-6)
            if len(split):
                v = split[0]
                raise ValueError(f"Split surface {name} {label}: move vertices {twin[v]} and {v} together")
            edits[name][label] = delta
    return edits


def create(data, reference, path, edits):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene["geometry_signature"] = data["geometrySignature"]
    scene["motion_signature"] = data["signature"]
    scene.render.fps = data["fps"]
    scene.frame_start, scene.frame_end = 1, len(data["progress"])
    materials = {}
    for key, rgb in COLORS.items():
        materials[key] = bpy.data.materials.new(key)
        materials[key].diffuse_color = (*rgb, 1)
    tendon = bpy.data.materials.new("Tendon")
    tendon.diffuse_color = (.9, .75, .5, 1)
    groups = {}
    for key in ("01 Muscles", "02 Shoulder", "03 Ribs"):
        groups[key] = bpy.data.collections.new(key)
        scene.collection.children.link(groups[key])
    for clip in data["clips"]:
        for label, step in (("Start", 0), ("Top", clip["intervals"]//2), ("End", clip["intervals"])):
            scene.timeline_markers.new(clip["id"] + " / " + label, frame=clip["first"] + step)
    for part in data["nodes"]:
        name = part["id"]
        muscle = name in reference
        moving = name in data["transforms"]
        xyz = reference[name][0] if muscle else np.array(part["positions"]).reshape(-1, 3)
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(z_up(xyz).tolist(), [], part["triangles"].tolist(), shade_flat=False)
        mesh.update()
        mesh.materials.append(materials[part["color"]])
        if "layout" in part:
            mesh.materials.append(tendon)
            boundary = part["layout"]["junction"] * part["layout"]["count"]
            for face in mesh.polygons:
                if min(face.vertices) >= boundary:
                    face.material_index = 1
        obj = bpy.data.objects.new(name, mesh)
        groups["01 Muscles" if muscle else "02 Shoulder" if moving else "03 Ribs"].objects.link(obj)
        obj["structure"] = part["label"] + " / " + part["side"]
        obj.hide_select = not muscle
        if muscle:
            animate_muscle(obj, part, reference[name], np.array(data["progress"]))
            for label, delta in edits.get(name, {}).items():
                key = obj.data.shape_keys.key_blocks[label]
                key.data.foreach_set("co", (z_up(xyz) + delta).astype("f").ravel())
            obj.lock_location = obj.lock_rotation = obj.lock_scale = (True, True, True)
        elif moving:
            animate_bone(obj, np.array(data["transforms"][name]))
        else:
            obj.location = z_up(np.array(part["center"]))
    scene.frame_set(1)
    active = scene.objects["latissimus-left"]
    bpy.context.view_layer.objects.active = active
    active.select_set(True)
    for screen in bpy.data.screens:
        for area in screen.areas:
            view = area.spaces.active
            if area.type == 'VIEW_3D':
                view.region_3d.view_location = (0, -.055, 1.26)
                view.region_3d.view_rotation = Vector((0, 1, .04)).to_track_quat('Z', 'Y')
                view.region_3d.view_distance = 1.05
                view.region_3d.view_perspective = 'ORTHO'
                view.overlay.show_floor = view.overlay.show_axis_x = view.overlay.show_axis_y = False
                view.shading.color_type = 'MATERIAL'
    bpy.data.texts.new("README").write(
        "Muscle studio / shoulder study. Metres. Torso fixed.\n"
        "Select a muscle > Data > Shape Keys > Edit.All, Edit.Hang, Edit.Mid or Edit.Top.\n"
        "Sculpt the shared offset without changing topology. Anchor groups are review landmarks.\n"
        "Keep Basis, Motion keys, curves and guides intact. Return to Object Mode and Save As.\n"
        + "\n".join(f"{c['id']}  {c['first']}–{c['first']+c['intervals']}" for c in data["clips"])
        + "\n" + CREDIT)
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


def vertices(mesh, part, topology=True):
    if len(mesh.vertices) != part["n"] or len(mesh.loops) != len(part["faces"]):
        raise ValueError("Changed topology " + part["id"])
    if topology:
        ids = np.empty(len(mesh.loops), dtype='i')
        mesh.loops.foreach_get('vertex_index', ids)
        if not np.array_equal(ids.reshape(-1, 3), part["triangles"]):
            raise ValueError("Changed indices " + part["id"])
    xyz = np.empty((part["n"], 3), dtype='f')
    mesh.vertices.foreach_get('co', xyz.ravel())
    return xyz


def evaluate(data, reference):
    scene = bpy.context.scene
    if scene.get("motion_signature") != data["signature"]:
        raise ValueError("Incompatible atlas or motion version")
    if scene.render.fps != data["fps"] or scene.render.fps_base != 1 or bpy.context.mode != 'OBJECT':
        raise ValueError("Restore scene FPS and Object Mode")
    edits = corrections(data)
    baked = {name: np.empty_like(x) for name, x in reference.items()}
    for part in data["nodes"]:
        name = part["id"]
        obj = scene.objects.get(name)
        if not obj or obj.type != 'MESH' or obj.modifiers or obj.constraints or obj.parent:
            raise ValueError("Expected unmodified mesh object " + name)
        xyz = vertices(obj.data, part)
        if name not in reference:
            if obj.data.shape_keys or not np.allclose(xyz, z_up(np.array(part["positions"]).reshape(-1, 3)), atol=1e-7):
                raise ValueError("Guide changed " + name)
        elif obj.show_only_shape_key or not obj.data.shape_keys:
            raise ValueError("Unpin shape keys on " + name)
    for i in range(len(data["progress"])):
        scene.frame_set(i + 1)
        graph = bpy.context.evaluated_depsgraph_get()
        for part in data["nodes"]:
            name = part["id"]
            obj = scene.objects[name].evaluated_get(graph)
            if name in reference:
                if not np.allclose(obj.matrix_world, np.eye(4), atol=1e-7):
                    raise ValueError("Muscle transform changed " + name)
                xyz = vertices(obj.data, part, False)
                t = data["progress"][i]
                keys = edits[name]
                expected = (z_up(reference[name][i]) + keys["Edit.All"] + (1-t)*keys["Edit.Hang"]
                            + 4*t*(1-t)*keys["Edit.Mid"] + t*keys["Edit.Top"])
                if not np.allclose(xyz, expected, atol=.00003, rtol=0):
                    raise ValueError("Restore Basis, Motion and shared key weights " + name)
                baked[name][i] = xyz[:, [0, 2, 1]] * [1, 1, -1]
            else:
                pose = data["transforms"][name][i] if name in data["transforms"] else [*part["center"], 0, 0, 0, 1]
                matrix = Quaternion([pose[6], *z_up(np.array(pose[3:6]))]).to_matrix().to_4x4()
                matrix.translation = z_up(np.array(pose[:3]))
                if not np.allclose(obj.matrix_world, matrix, atol=1e-6, rtol=0):
                    raise ValueError("Guide motion changed " + name)
    return baked


def volume(x, faces):
    # Signed tetrahedral volume is only a mesh diagnostic.
    a, b, c = (x.astype(float) - x.mean(0))[faces].transpose(1, 0, 2)
    return abs(np.einsum('ij,ij->', a, np.cross(b, c))) / 6


def tree(xyz, faces):
    return BVHTree.FromPolygons(xyz.tolist(), faces.tolist(), all_triangles=True)


def inspect(data, reference, baked, edited):
    report = dict(signature=data["signature"], atlasSha256=data["atlasSha256"], fps=data["fps"],
                  blender=bpy.app.version_string, edited=edited, clips={}, credit=CREDIT)
    parts = {n["id"]: n for n in data["nodes"]}
    guides = {k: tree(np.array(n["positions"]).reshape(-1, 3), n["triangles"])
              for k, n in parts.items() if k not in baked}
    for clip in data["clips"]:
        start, count = clip["offset"], clip["intervals"] + 1
        section = slice(start, start + count)
        results = {}
        report["clips"][clip["id"]] = dict(first=clip["first"], frames=count, muscles=results)
        for name, poses in baked.items():
            part = parts[name]
            x = poses[section]
            delta = np.linalg.norm(x - reference[name][section], axis=2) * 1000
            seam = np.linalg.norm(x[0] - x[-1], axis=1).max() * 1000
            pin = delta[:, [v for group in part["pins"].values() for v in group]].max()
            if not np.isfinite(x).all() or seam > .02 or pin > .1 or (not edited and delta.max() > .1):
                raise ValueError(f"Check {name} / {clip['id']} seam {seam} mm, anchor {pin} mm, max {delta.max()} mm")
            volumes = np.array([volume(p, part["triangles"]) for p in x])
            if volumes.min() < 1e-10:
                raise ValueError("Degenerate volume " + name)
            ratio = volumes / volumes[0]
            overlaps = {}
            for frame in sorted({0, (count-1)//4, (count-1)//2, 3*(count-1)//4, count-1}):
                hits = {}
                for key, guide in guides.items():
                    bone = parts[key]
                    if bone["side"] != part["side"]:
                        continue
                    # Test in the rigid guide's coordinates, so its BVH can be reused.
                    points = x[frame] - bone["center"]
                    if key in data["transforms"]:
                        pose = data["transforms"][key][start+frame]
                        r = Quaternion([pose[6], *pose[3:6]]).to_matrix()
                        points = (x[frame] - pose[:3]) @ np.array(r)
                    pairs = guide.overlap(tree(points, part["triangles"]))
                    if pairs:
                        hits[key] = len(pairs)
                for key, other in baked.items():
                    if key == name or parts[key]["side"] != part["side"]:
                        continue
                    # Posed muscles already share the fixed torso coordinate system.
                    pairs = tree(other[start+frame], parts[key]["triangles"]).overlap(tree(x[frame], part["triangles"]))
                    if pairs:
                        hits[key] = len(pairs)
                overlaps[str(clip["first"] + frame)] = hits
            results[name] = dict(maxChangeMm=float(delta.max()), peakFrame=int(delta.max(1).argmax()+clip["first"]),
                                 anchorChangeMm=float(pin), seamMm=float(seam),
                                 volumeRange=[float(ratio.min()), float(ratio.max())], overlapPairs=overlaps)
    return report


def main(path, command, source=None):
    data = json.loads((path / "input.json").read_text())
    samples = np.fromfile(path / "samples.bin", '<f4').reshape(len(data["progress"]), -1, 3)
    reference = {}
    cursor = 0
    for part in data["nodes"]:
        part["triangles"] = np.array(part["faces"]).reshape(-1, 3)
        part["color"] = part["label"] if part["label"] in COLORS else "ribs"
        if "pins" in part:
            reference[part["id"]] = samples[:, cursor:cursor+part["n"]]
            cursor += part["n"]
    edited = source is not None
    if command == "build":
        edits = {}
        if source:
            bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
            edits = corrections(data)
        source = path / "source.blend"
        create(data, reference, source, edits)
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    baked = evaluate(data, reference)
    report = inspect(data, reference, baked, edited)
    write_glb(path / "muscles.glb", data, baked)
    np.concatenate(list(baked.values()), axis=1).tofile(path / "evaluated.bin")
    (path / "report.json").write_text(json.dumps(report, allow_nan=False))


if __name__ == "__main__":
    directory, mode, *inputs = sys.argv[sys.argv.index("--")+1:]
    main(Path(directory), mode, *map(Path, inputs))
