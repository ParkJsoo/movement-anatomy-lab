import { Matrix4, Vector3 } from 'three';
import { center } from './angularSamples';
import { sameIdentity, type MotionClip } from './motion';
import { wristFixed, wristMuscles } from './wristPose';

// This rig is calibrated on the flexion mesh in world coordinates. The
// playback deviation clips have different carpal alignment and ECU topology.
const source = {
  clip: 'wrist-flexion-ee9a0c08ac319adea72645ecd44baa10d9ee792ae26e5ddaa0014c319b3be587',
  asset: 'bp3d4-wrist-five-e4dd05e38bdacfcf', explanation: 'wrist-motion-five-d83713669cfa199f',
};
const min = -18, max = 12;
const axis = new Vector3(-.029609137, 0, -.999561553).normalize();
const transverse = new Vector3(.99101208, -.130511647, -.029355883).normalize();
const pivot = new Vector3(-255, 797.5, 120), proximal = new Vector3(-252, 803.5, 119);

// Translation coefficients in model mm, one row per rigid group:
// scaphoid, lunate, triquetrum + pisiform, distal row + hand.
// Three XYZ vectors weight u, u(1-u) and u(1-u)(2u-1). The lunate
// correction accounts for the common neutral alignment in this mesh.
const ulnar = [
  [-0.1463367, 0.0655608, -0.0435061, 0.0002698, -0.0001354, 4.52e-05, 0.0010888, -0.0005131, 0.0001703],
  [-0.1722827, 0.3060444, -0.0266632, -0.008884, 0.0089043, -0.002283, -0.0035632, 0.0022871, -0.0004299],
  [1.3254585, 1.9247401, 1.0042112, 0.0408333, 0.0476881, 0.0247395, 0.0607965, 0.1025501, 0.0434091],
  [-1.0068392, -2.1563453, -0.9340418, -0.0322191, -0.056457, -0.0225017, -0.0583221, -0.1043242, -0.0431495],
];
const radial = [
  [0.2477017, -0.3688221, 0.1581356, -0.0001529, 0.0021402, -0.0002814, 0.0010505, -0.0027422, -0.0003084],
  [0.5809514, 0.3450433, 0.1237859, -0.0015935, -0.0004599, -0.000103, 0.0021073, 0.0010536, 6.92e-05],
  [0.2340013, -0.2325039, 0.0681207, -0.0011116, 0.0011177, -0.0003129, 0.0023141, -0.0022305, 0.000623],
  [-0.7768344, -0.9743598, 1.2714441, 0.0020528, 0.0020901, -0.0026096, -0.0040382, -0.0048698, 0.0059277],
];

function transform(group: number, angle: number, rate: number) {
  const coefficients = (angle < 0 ? ulnar : radial)[group];
  const shift = (i: number) => rate * (coefficients[i] +
    (1 - rate) * (coefficients[i + 3] + (2 * rate - 1) * coefficients[i + 6]));
  const distal = group === 3, origin = distal ? pivot : proximal;
  const radians = angle * Math.PI / 180;
  const rotation = new Matrix4().makeRotationAxis(axis, radians * (distal ? 1 : group === 0 ? .31 : .2));
  // The proximal row also flexes radially and extends ulnarly.
  if (!distal) rotation.multiply(new Matrix4().makeRotationAxis(transverse, -radians * (group === 0 ? .5 : .63)));
  const t = origin.clone().applyMatrix4(rotation).negate().add(origin);
  return rotation.setPosition(t.x + shift(0), t.y + shift(1), t.z + shift(2));
}

function smooth(value: number, lo: number, hi: number) {
  const u = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
  return u * u * (3 - 2 * u);
}

// Slide along the local tendon direction, tapering into the muscle belly.
// Offsets are geometric corrections in this model, not measurements of strain.
const slides = new Map([
  ['FJ1496', { insertion: 794, transition: 824, ulnar: -3, radial: 0, direction: new Vector3(.3, 1, -.35) }],
  ['FJ1489', { insertion: 788, transition: 825, ulnar: -5.8, radial: 1, direction: new Vector3(.2, 1, -.25) }],
  ['FJ1490', { insertion: 788, transition: 839, ulnar: -7.8, radial: 2, direction: new Vector3(.16, 1, -.20) }],
  ['FJ1472', { insertion: 778, transition: 832, ulnar: 3.3, radial: -3.3, direction: new Vector3(.06, 1, -.35) }],
]);
const groups = new Map([
  ['FJ3383', 0], ['FJ3374', 1], ['FJ3390', 2], ['FJ3382', 2],
  ['FJ1473', 2], ['FJ1518', 2], // FCU follows the pisiform, not the metacarpals.
]);

// On six narrow triangles, keep the middle vertex's displacement close
// to that of its projection on the longest edge. Include welded duplicates.
type Support = [left: number, right: number, fraction: number, vertices: number[]];
const supports = new Map<string, Support[]>([
  ['FJ1489', [[103,118,.703132,[114]], [1148,115,.620908,[107,1155,1156]], [181,1173,.846692,[148]]]],
  ['FJ1472', [[40,23,.581945,[1266]], [1459,1323,.848942,[1324]]]],
  ['FJ1473', [[178,1471,.615529,[1574]]]],
]);

function stabilize(id: string, base: Float32Array, out: Float32Array) {
  const edges = supports.get(id);
  if (!edges) return;
  const weight = id === 'FJ1473' ? .55 : .65;
  for (const [left, right, fraction, vertices] of edges) {
    for (let i = 0; i < 3; i++) {
      const a = left * 3 + i, b = right * 3 + i;
      const delta = (out[a] - base[a]) * (1 - fraction) + (out[b] - base[b]) * fraction;
      for (const vertex of vertices) {
        const j = vertex * 3 + i;
        out[j] += weight * (base[j] + delta - out[j]);
      }
    }
  }
}

function clamp(degree: number) {
  if (!Number.isFinite(degree)) throw Error('손목 기울기 각도를 확인해 주세요.');
  return Math.max(min, Math.min(max, degree));
}

export function createDeviation(clip: MotionClip) {
  const invalid = '오른쪽 손목 기울이기에 맞는 자료가 아닙니다.';
  if (!sameIdentity(clip.identity, source) || clip.frameCount !== 121 || clip.structures.length !== 36 ||
      clip.structures.some(s => (s.layer === 'bones') === wristMuscles.has(s.id))) throw Error(invalid);
  const rest = new Map(clip.structures.map(s => {
    const base = new Float32Array(s.count * 3);
    clip.writeWorldPositions(s.id, 0, base);
    return [s.id, base];
  }));
  const required = [...wristFixed, ...wristMuscles, ...groups.keys(), 'FJ3325', 'FJ3352', 'FJ3354', 'FJ3358'];
  if (rest.size !== 36 || required.some(id => !rest.has(id))) throw Error(invalid);
  if (rest.get('FJ1489')!.length !== 1564 * 3 || rest.get('FJ1472')!.length !== 1601 * 3 ||
      rest.get('FJ1473')!.length !== 1598 * 3) throw Error(invalid);
  const wrist = center(rest.get('FJ3325')!);
  const p = new Vector3(), start = new Vector3();
  return {
    pivot: pivot.clone(), axis: axis.clone(), wrist, min, max,
    handleAt(degree: number) {
      const a = clamp(degree);
      return wrist.clone().applyMatrix4(transform(3, a, a / (a < 0 ? min : max)));
    },
    write(id: string, degree: number, out: Float32Array) {
      const base = rest.get(id), a = clamp(degree);
      if (!base || out.length !== base.length) throw Error('손목 구조를 확인해 주세요.');
      if (a === 0 || wristFixed.has(id)) return out.set(base);
      const group = groups.get(id) ?? 3, rate = a / (a < 0 ? min : max);
      const matrix = transform(group, a, rate);
      const soft = wristMuscles.has(id), slide = slides.get(id);
      // Keep the insertion patch rigid and the proximal attachments fixed.
      const insertion = slide?.insertion ?? 800;
      const transition = slide?.transition ?? 830;
      for (let i = 0; i < base.length; i += 3) {
        start.fromArray(base, i);
        p.copy(start).applyMatrix4(matrix);
        if (soft) {
          const w = smooth(start.y, insertion, transition);
          p.lerp(start, w);
          if (slide) {
            const distance = rate * (a < 0 ? slide.ulnar : slide.radial);
            p.addScaledVector(slide.direction, distance * (w - smooth(start.y, insertion, 943)));
          }
        }
        p.toArray(out, i);
      }
      stabilize(id, base, out);
    },
  };
}
