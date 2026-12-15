import { wristSurfaces } from './surfaceEditions';
import { reviewedPack } from './reviewedPacks';
import { Matrix4, Vector3 } from 'three';
import { center, interpolate } from './angularSamples';
import { sameIdentity, type MotionClip, type Study } from './motion';

const versions = [
  {
    manifest: '4d8f41030d81ab8326b17bde1ef38f5a0101a360bd5657bbadb578285976e5e3',
    clip: 'wrist-flexion-ee9a0c08ac319adea72645ecd44baa10d9ee792ae26e5ddaa0014c319b3be587',
  },
  {
    manifest: 'ac58f05066228b5b0c90109f4520b44ba9a7476e6772d22a8918433f54969125',
    clip: 'wrist-extension-623e91ed2101d257ac34abac3363dd050a12ac46b0a9c4263d483daf4c6767d8',
  },
].map(({ manifest, clip }) => ({
  manifest, identity: { clip, asset: 'bp3d4-wrist-five-e4dd05e38bdacfcf', explanation: 'wrist-motion-five-d83713669cfa199f' },
}));

const wristPairs = [
  versions,
  wristSurfaces.map(({ manifest, clip }, i) => ({
    manifest, identity: { ...versions[i].identity, clip },
  })),
];

export function wristCondition(identity: MotionClip['identity']) {
  return wristPairs[0].findIndex((_, i) =>
    wristPairs.some(pair => sameIdentity(pair[i].identity, identity)));
}

export function supportsWrist(study: Study): boolean {
  return study.id === 'wrist-motion' && wristPairs.some(pair => pair.every(({ manifest, identity }, index) => {
    const source = study.clips[index];
    return source && reviewedPack(source.manifestSha256, manifest) && sameIdentity(source.identity, identity) &&
      source.starts.join(',') === '0,1,48,65,120';
  }));
}

export const wristFixed: ReadonlySet<string> = new Set(['FJ3368', 'FJ3349', 'FJ3391']);
export const wristMuscles: ReadonlySet<string> = new Set(['FJ1496', 'FJ1489', 'FJ1490', 'FJ1472', 'FJ1473', 'FJ1518']);
const scaphoid = 'FJ3383', lunate = 'FJ3374', triquetrum = 'FJ3390', pisiform = 'FJ3382';
const metacarpal = 'FJ3354', handle = 'FJ3325';
const peak = 48, limit = 26, radians = Math.PI / 180;

// Measure the third metacarpal's signed turn about the oblique carpal axis.
// Center both sets first so the authored sliding motion contributes no angle.
function turn(base: Float32Array, origin: Vector3, points: Float32Array, axis: Vector3) {
  const target = center(points), a = new Vector3(), b = new Vector3();
  let dot = 0, cross = 0;
  for (let i = 0; i < base.length; i += 3) {
    a.fromArray(base, i).sub(origin);
    b.fromArray(points, i).sub(target);
    dot += a.dot(b) - a.dot(axis) * b.dot(axis);
    cross += a.cross(b).dot(axis);
  }
  return Math.atan2(cross, dot) / radians;
}

interface Group {
  fraction: number;
  origin: Vector3;
  shifts: Float32Array[];
}
type Samples = Map<string, Float32Array[]>;
export type WristPose = ReturnType<typeof createWristPose>;

export function createWristPose(clip: MotionClip) {
  const invalid = '직접 움직일 수 있는 오른쪽 손목 자료가 아닙니다.';
  const condition = wristCondition(clip.identity);
  const sizes = new Map(clip.structures.map(s => [s.id, s.count * 3]));
  const required = [...wristFixed, ...wristMuscles, scaphoid, lunate, triquetrum, pisiform, metacarpal, handle];
  if (condition < 0 || clip.frameCount !== 121 || clip.structures.length !== 36 || sizes.size !== 36 ||
      required.some(id => !sizes.has(id)) || clip.structures.some(s => (s.layer === 'bones') === wristMuscles.has(s.id)))
    throw Error(invalid);

  const read = (id: string, frame: number) => {
    const out = new Float32Array(sizes.get(id)!);
    clip.writeWorldPositions(id, frame, out);
    return out;
  };
  const samples: Samples = new Map(clip.structures.map(({ id }) =>
    [id, Array.from({ length: wristMuscles.has(id) ? peak + 1 : 1 }, (_, i) => read(id, i))]));
  const start = (id: string) => center(samples.get(id)![0]);
  const axis = start(lunate).sub(start(scaphoid)).normalize().multiplyScalar(condition === 0 ? -1 : 1);
  const base = samples.get(metacarpal)![0], origin = start(metacarpal);
  const angles = Array.from({ length: clip.frameCount }, (_, i) => {
    const angle = turn(base, origin, read(metacarpal, i), axis);
    const end = i === 0 || i === 120 ? 0 : i >= peak && i <= 64 ? limit : undefined;
    if (end !== undefined && Math.abs(angle - end) > .001) throw Error(invalid);
    return end ?? angle;
  });
  if (!angles.every((a, i) => a >= 0 && a <= limit &&
      (i === 0 || (i <= peak ? a > angles[i - 1] : i <= 64 || a < angles[i - 1])))) throw Error(invalid);

  // Each authored bone group has its own translation, including the distal
  // row's compound turn. Track one centroid per group, never blend bone vertices.
  function group(id: string, fraction: number): Group {
    const origin = start(id);
    const shifts = Array.from({ length: peak + 1 }, (_, i) =>
      new Float32Array(center(read(id, i)).sub(origin).toArray()));
    return { fraction, origin, shifts };
  }
  const ulnar = group(triquetrum, .5);
  const proximal = new Map([
    [scaphoid, group(scaphoid, condition === 0 ? .76 : .9)],
    [lunate, group(lunate, .5)], [triquetrum, ulnar], [pisiform, ulnar],
  ]);
  return sampledPose(samples, angles, axis, proximal, group(metacarpal, 1));
}

function sampledPose(samples: Samples, angles: number[], axis: Vector3, proximal: Map<string, Group>, distal: Group) {
  const wrist = center(samples.get(handle)![0]);
  const delta = new Float32Array(3), matrix = new Matrix4(), point = new Vector3();
  const clamp = (degrees: number) => {
    if (!Number.isFinite(degrees)) throw Error('손목 각도를 확인해 주세요.');
    return Math.max(0, Math.min(limit, degrees));
  };
  function transform(group: Group, degree: number) {
    interpolate(group.shifts, angles, degree, delta);
    matrix.makeRotationAxis(axis, degree * radians * group.fraction);
    point.copy(group.origin).applyMatrix4(matrix).negate().add(group.origin);
    return matrix.setPosition(point.x + delta[0], point.y + delta[1], point.z + delta[2]);
  }
  return {
    // Proximal reference for the overlay only. This is not a hinge center.
    pivot: new Vector3(-252, 803.5, 119), axis, wrist, limit,
    angleAt(frame: number) {
      if (!Number.isInteger(frame) || frame < 0 || frame >= angles.length) throw Error('없는 손목 자세입니다.');
      return angles[frame];
    },
    handleAt(degrees: number) {
      return wrist.clone().applyMatrix4(transform(distal, clamp(degrees)));
    },
    write(id: string, degrees: number, out: Float32Array) {
      const values = samples.get(id), degree = clamp(degrees);
      if (!values || values[0].length !== out.length) throw Error('손목 구조를 확인해 주세요.');
      const base = values[0];
      if (degree === 0 || wristFixed.has(id)) return out.set(base);
      if (wristMuscles.has(id)) return interpolate(values, angles, degree, out);
      const m = transform(proximal.get(id) ?? distal, degree);
      for (let i = 0; i < base.length; i += 3) point.fromArray(base, i).applyMatrix4(m).toArray(out, i);
    },
  };
}
