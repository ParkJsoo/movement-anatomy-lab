import { Matrix4, Vector3 } from 'three';
import { center } from './angularSamples';
import type { ElbowPose } from './elbowPose';
import { sameIdentity, type MotionClip } from './motion';

const identity = {
  clip: 'elbow-wrist-original-bf2c3d8c0dcdb9ca0e1a47826db6af4cb7efa48d504b687517264ba744b63f80',
  asset: 'bp3d4-elbow-e45bf2d031f3a378',
  explanation: 'elbow-flexion-a82d80a4a5709c1eaf8536b503b019216c7df1a79b84a5c3b2d8086dd5266659',
};
const tip = 'FJ3196';
const proximal = new Map([['FJ3383', 0], ['FJ3374', 1], ['FJ3390', 2], ['FJ3382', 2]]);
const hand = [
  ...proximal.keys(), 'FJ3361', 'FJ3350', 'FJ3388', 'FJ3389', 'FJ3367', 'FJ3352', 'FJ3354', 'FJ3356',
  'FJ3358', 'FJ3327', 'FJ3322', 'FJ3325', 'FJ3326', 'FJ3323', 'FJ3303', 'FJ3306', 'FJ3292', 'FJ3304',
  'FJ3198', 'FJ3193', tip, 'FJ3197', 'FJ3194',
];

// Palm-up wrist flexion fit in the elbow mesh's neutral world frame.
// The signed flexion axis and both centers are in world (x,z,-y).
const axis = new Vector3(-.9910120797, .1305116474, .0293558832).normalize();
const radiocarpal = new Vector3(-252, 803.5, 119);
const midcarpal = new Vector3(-255, 797.5, 120);
const rad = Math.PI / 180;

// Model glides in mm for scaphoid, lunate, triquetrum + pisiform,
// then distal row + hand. Each row contains three XYZ coefficients.
const glides = [
  [.1305264156, -.0933742548, -.2592314057, .0005082197, -.0413539262, .0324189734, -.0046832413, -.0532737607, .0418116385],
  [.1599524501, -.0134158573, -.0240054222, .0055800936, -.0023150339, .0002567291, .0101775592, -.0005632105, -.0014195241],
  [.1968571901, .0807537551, .031088917, -.0007749521, -.0000454233, -.0002204647, .0083806589, .0001650584, .0022944368],
  [-.407729268, -.4056967775, .6187347399, .0007341097, .0008381428, -.0007239667, -.0064883441, -.006066488, .00468502],
];

function rotation(pivot: Vector3, angle: number) {
  const m = new Matrix4().makeRotationAxis(axis, angle * rad);
  return m.setPosition(pivot.clone().applyMatrix4(m).negate().add(pivot));
}

function flexion(group: number, angle: number) {
  const u = angle / 26, c = glides[group];
  const glide = (i: number) => u * (c[i] + (1 - u) * (c[i + 3] + (2 * u - 1) * c[i + 6]));
  const m = rotation(radiocarpal, angle * (group === 0 ? .76 : .5));
  if (group === 3) m.multiply(rotation(midcarpal, angle * .5));
  return m.setPosition(new Vector3().setFromMatrixPosition(m).add(new Vector3(glide(0), glide(1), glide(2))));
}

function clamp(value: number, max: number) {
  if (!Number.isFinite(value)) throw Error('팔꿈치와 손목 각도를 확인해 주세요.');
  return Math.max(0, Math.min(max, value));
}

export function createHandPose(clip: MotionClip, elbow: ElbowPose) {
  const invalid = '손바닥을 위로 한 오른팔 자료를 확인해 주세요.';
  const sizes = new Map(clip.structures.filter(s => s.layer === 'bones').map(s => [s.id, s.count * 3]));
  if (!sameIdentity(clip.identity, identity) || clip.frameCount !== 121 || clip.structures.length !== 37 ||
      sizes.size !== 32 || hand.some(id => !sizes.get(id))) throw Error(invalid);

  const base = new Map(hand.map(id => {
    const out = new Float32Array(sizes.get(id)!);
    elbow.write(id, 0, out);
    return [id, out] as const;
  }));
  const points = new Float32Array(sizes.get(tip)!);
  clip.writeWorldPositions(tip, 0, points);
  const neutral = base.get(tip)!;
  if (points.some((p, i) => p !== neutral[i])) throw Error(invalid);
  const target = center(neutral);
  return {
    pivot: elbow.pivot,
    tipAt(elbowDegrees: number, wristDegrees: number) {
      const p = target.clone().applyMatrix4(flexion(3, clamp(wristDegrees, 26)));
      return elbow.rotate(p, clamp(elbowDegrees, 75));
    },
    write(id: string, elbowDegrees: number, wristDegrees: number, out: Float32Array) {
      const e = clamp(elbowDegrees, 75), w = clamp(wristDegrees, 26);
      const source = base.get(id);
      if (!source || w === 0) return elbow.write(id, e, out);
      if (out.length !== source.length) throw Error(invalid);
      // Compose in distal-to-proximal order. Rotate the translation
      // about the elbow once, keeping the vertex loop allocation-free.
      const m = flexion(proximal.get(id) ?? 3, w);
      const offset = elbow.rotate(new Vector3().setFromMatrixPosition(m), e);
      m.premultiply(new Matrix4().makeRotationX(-e * rad)).setPosition(offset);
      const point = new Vector3();
      for (let i = 0; i < source.length; i += 3)
        point.fromArray(source, i).applyMatrix4(m).toArray(out, i);
    },
  };
}
