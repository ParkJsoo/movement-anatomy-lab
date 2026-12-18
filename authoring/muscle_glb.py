"""One Y-up mesh per structure, shared morph targets, independent glTF animation tracks."""

import json
import struct

import numpy as np

CREDIT = (
    "BodyParts3D, © The Database Center for Life Science. "
    "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/ CC BY 4.0 "
    "https://creativecommons.org/licenses/by/4.0/ Selected bones, "
    "repositioned, recoloured and animated. Illustrative latissimus and reconstructed teres major by Movement Anatomy Lab. "
    "Local review only, no anatomical validation."
)
COLORS = {"넓은등근": (.59, .096, .063), "큰원근": (.95, .36, .13),
          "어깨뼈": (.05, .48, .42), "위팔뼈": (.86, .62, .31),
          "빗장뼈": (.36, .65, .76), "ribs": (.45, .51, .57)}


def fit(poses):
    """Approximate all clips together. Normalize each signed key to Blender's [-1,1]."""
    delta = (poses.astype(float) - poses[0]).reshape(len(poses), -1)
    values, axes = np.linalg.eigh(delta @ delta.T)
    for limit in (4, 6, 8, 12, 16, 24):
        axes_k = axes[:, ::-1][:, :min(limit, int((values > 1e-15).sum()))]
        scale = np.max(np.abs(axes_k), axis=0)
        targets = ((axes_k.T @ delta) * scale[:, None]).astype('f')
        weights = (axes_k / scale).astype('f')
        error = np.linalg.norm((weights @ targets - delta).reshape(-1, 3), axis=1)
        if error.max() < 0.000025:
            return targets.reshape(-1, poses.shape[1], 3), weights
    raise ValueError("Motion needs more than 24 shape keys at 0.025 mm tolerance")


def write_glb(path, data, baked):
    raw = bytearray()
    doc = dict(asset=dict(version="2.0", generator="Movement Anatomy Lab", copyright=CREDIT),
               scene=0, scenes=[dict(nodes=list(range(len(data["nodes"]))))], nodes=[], meshes=[],
               animations=[], materials=[], accessors=[], bufferViews=[])

    def accessor(array, kind, index=False):
        a = np.asarray(array, dtype='<u4' if index else '<f4').reshape(-1, {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[kind])
        view = len(doc["bufferViews"])
        doc["bufferViews"].append(dict(buffer=0, byteOffset=len(raw), byteLength=a.nbytes))
        raw.extend(a.tobytes())
        doc["accessors"].append(dict(bufferView=view, componentType=5125 if index else 5126,
                                     count=len(a), type=kind, min=a.min(0).tolist(), max=a.max(0).tolist()))
        return len(doc["accessors"]) - 1

    for name, color in COLORS.items():
        material = dict(baseColorFactor=[*color, 1], roughnessFactor=.8, metallicFactor=0)
        doc["materials"].append(dict(name=name, doubleSided=True, pbrMetallicRoughness=material))

    painted = len(doc["materials"])
    doc["materials"].append(dict(name="Belly and tendon", doubleSided=True,
                                 pbrMetallicRoughness=dict(roughnessFactor=.8, metallicFactor=0)))
    times = []
    for clip in data["clips"]:
        doc["animations"].append(dict(name=clip["id"], samplers=[], channels=[]))
        times.append(accessor(np.arange(clip["intervals"] + 1) / data["fps"], "SCALAR"))

    def track(index, field, array, kind):
        for clip, time, animation in zip(data["clips"], times, doc["animations"]):
            start = clip["offset"]
            output = accessor(array[start:start + clip["intervals"] + 1], kind)
            animation["channels"].append(dict(sampler=len(animation["samplers"]), target=dict(node=index, path=field)))
            animation["samplers"].append(dict(input=time, output=output, interpolation="LINEAR"))

    for i, part in enumerate(data["nodes"]):
        name = part["id"]
        node = dict(name=name, mesh=i, extras={k: part[k] for k in ("id", "label", "side", "layer", "area", "en")})
        base = baked[name][0] if name in baked else part["positions"]
        primitive = dict(attributes=dict(POSITION=accessor(base, "VEC3")),
                         indices=accessor(part["faces"], "SCALAR", True),
                         material=list(COLORS).index(part["color"]))
        if "colors" in part:
            primitive["attributes"]["COLOR_0"] = accessor(part["colors"], "VEC3")
            primitive["material"] = painted
        mesh = dict(name=name, primitives=[primitive])
        if name in baked:
            targets, weights = fit(baked[name])
            if len(targets):
                mesh["weights"] = [0.] * len(targets)
                primitive["targets"] = [dict(POSITION=accessor(t, "VEC3")) for t in targets]
                track(i, "weights", weights, "SCALAR")
        else:
            node["translation"] = part["center"]
            if name in data["transforms"]:
                poses = np.array(data["transforms"][name])
                node.update(translation=poses[0, :3].tolist(), rotation=poses[0, 3:].tolist())
                track(i, "translation", poses[:, :3], "VEC3")
                track(i, "rotation", poses[:, 3:], "VEC4")
        doc["nodes"].append(node)
        doc["meshes"].append(mesh)
    doc["buffers"] = [dict(byteLength=len(raw))]
    meta = json.dumps(doc, separators=(',', ':'), allow_nan=False).encode()
    meta += b' ' * (-len(meta) % 4)
    header = struct.pack('<4sIII4s', b'glTF', 2, 28 + len(meta) + len(raw), len(meta), b'JSON')
    path.write_bytes(header + meta + struct.pack('<I4s', len(raw), b'BIN\0') + raw)
