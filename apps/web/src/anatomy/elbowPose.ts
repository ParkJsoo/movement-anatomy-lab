import { Vector3 } from 'three';
import { sameIdentity, type MotionClip, type Study } from './motion';

// This axis, the held phase and the moving surfaces belong to this one palm-up
// clip. A matching display name or an alternate forearm pose is not sufficient.
const manifest = '483ac1454a26a2c0bbd16ad3ca5799d73bdc94e8e6e8bba6562b603bf59faf88';
const identity = {
  clip: 'elbow-wrist-original-bf2c3d8c0dcdb9ca0e1a47826db6af4cb7efa48d504b687517264ba744b63f80',
  asset: 'bp3d4-elbow-e45bf2d031f3a378',
  explanation: 'elbow-flexion-a82d80a4a5709c1eaf8536b503b019216c7df1a79b84a5c3b2d8086dd5266659',
};
const fixed = new Set(['FJ3384', 'FJ3362', 'FJ3368']);
const muscles = new Set(['FJ1478', 'FJ1512', 'FJ1486', 'FJ1487', 'FJ1477']);
const ulna = 'FJ3391';
const lunate = 'FJ3374';
const peak = 48;
const radians = Math.PI / 180;
const limit = 75;

export function supportsElbow(study: Study): boolean {
  const source = study.clips[0];
  return study.id === 'elbow-flexion' && source.manifestSha256 === manifest &&
    sameIdentity(source.identity, identity) && source.starts.join(',') === '0,1,48,65,120';
}

function center(points: Float32Array) {
  const c = new Vector3();
  for (let i = 0; i < points.length; i += 3) {
    c.x += points[i];
    c.y += points[i + 1];
    c.z += points[i + 2];
  }
  return c.multiplyScalar(3 / points.length);
}

// Least-squares rotation around world -X. Centering the entire ulna removes
// translation and avoids timing assumptions about the two halves of the clip.
function flexion(base: Float32Array, start: Vector3, points: Float32Array) {
  const c = center(points);
  let dot = 0, cross = 0;
  for (let i = 0; i < points.length; i += 3) {
    const y0 = base[i + 1] - start.y, z0 = base[i + 2] - start.z;
    const y = points[i + 1] - c.y, z = points[i + 2] - c.z;
    dot += y0 * y + z0 * z;
    cross += z0 * y - y0 * z;
  }
  return Math.atan2(cross, dot) / radians;
}

// Cubic Hermite through four adjacent angular samples, with nonuniform
// secant weights and one-sided endpoint derivatives. No temporal blending.
function interpolate(values: Float32Array[], angles: number[], degree: number, out: Float32Array) {
  let hi = 1;
  while (hi < peak && angles[hi] < degree) hi++;
  const a = values[hi - 2], b = values[hi - 1], c = values[hi], d = values[hi + 1];
  const span = angles[hi] - angles[hi - 1], u = (degree - angles[hi - 1]) / span;
  const prev = angles[hi - 1] - angles[hi - 2], next = angles[hi + 1] - angles[hi];
  const left = a ? span / (prev + span) : 0;
  const right = d ? span / (next + span) : 0;
  for (let i = 0; i < out.length; i++) {
    const slope = (c[i] - b[i]) / span;
    const l = a ? left * ((b[i] - a[i]) / prev - slope) : 0;
    const r = d ? right * ((d[i] - c[i]) / next - slope) : 0;
    out[i] = b[i] * (1 - u) + c[i] * u + span * u * (1 - u) * ((1 - u) * l - u * r);
  }
}

export type ElbowPose = ReturnType<typeof createElbowPose>;

// Called on the first clip after supportsElbow and loadMotion's file checks.
export function createElbowPose(clip: MotionClip) {
  const invalid = '직접 움직일 수 있는 오른쪽 팔꿈치 자료가 아닙니다.';
  const sizes = new Map(clip.structures.map(s => [s.id, s.count * 3]));
  if (!sameIdentity(clip.identity, identity) || clip.frameCount !== 121 || sizes.size !== 37 ||
      [...fixed, ...muscles, ulna, 'FJ3349', lunate].some(id => !sizes.has(id)) ||
      clip.structures.some(s => (s.layer === 'bones') === muscles.has(s.id))) throw Error(invalid);

  const read = (id: string, frame: number) => {
    const out = new Float32Array(sizes.get(id)!);
    clip.writeWorldPositions(id, frame, out);
    return out;
  };
  const base = read(ulna, 0), start = center(base);
  const angles = Array.from({ length: clip.frameCount }, (_, frame) => {
    if (frame === 0 || frame === 120) return 0;
    if (frame >= peak && frame <= 64) return limit;
    return flexion(base, start, read(ulna, frame));
  });
  if (!angles.every((a, i) => a >= 0 && a <= limit && (i === 0 || i > peak || a > angles[i - 1])))
    throw Error(invalid);

  // The two centroids form a chord of a 75° arc. Its perpendicular
  // bisector locates the pivot in YZ. X only places the on-screen marker.
  const end = center(read(ulna, peak));
  const k = 0.5 / Math.tan(limit * radians / 2);
  const py = (start.y + end.y) / 2 + (end.z - start.z) * k;
  const pz = (start.z + end.z) / 2 - (end.y - start.y) * k;
  let x = 0, count = 0;
  for (let i = 0; i < base.length; i += 3) {
    if (Math.hypot(base[i + 1] - py, base[i + 2] - pz) < 20) { x += base[i]; count++; }
  }
  const samples = new Map(clip.structures.map(({ id }) =>
    [id, Array.from({ length: muscles.has(id) ? peak + 1 : 1 }, (_, i) => read(id, i))]));

  return sampledPose(samples, angles, new Vector3(count ? x / count : start.x, py, pz));
}

// Do not close over read() or its full playback buffer in the pose cache.
function sampledPose(samples: Map<string, Float32Array[]>, angles: number[], pivot: Vector3) {
  const {y:py,z:pz} = pivot;
  return {
    pivot,
    wrist: center(samples.get(lunate)![0]),
    angleAt(frame: number) {
      if (!Number.isInteger(frame) || frame < 0 || frame >= angles.length) throw Error('없는 팔꿈치 자세입니다.');
      return angles[frame];
    },
    rotate(point: Vector3, degrees: number) {
      const c = Math.cos(degrees * radians), s = Math.sin(degrees * radians);
      const y = point.y - py, z = point.z - pz;
      return new Vector3(point.x, py + c * y + s * z, pz - s * y + c * z);
    },
    write(id: string, degrees: number, out: Float32Array) {
      const values = samples.get(id);
      if (!values || values[0].length !== out.length || !Number.isFinite(degrees))
        throw Error('팔꿈치의 구조나 각도를 확인해 주세요.');
      const deg = Math.max(0, Math.min(limit, degrees));
      if (muscles.has(id)) return interpolate(values, angles, deg, out);
      const points = values[0];
      if (fixed.has(id) || deg === 0) return out.set(points);
      const c = Math.cos(deg * radians), s = Math.sin(deg * radians);
      for (let i = 0; i < points.length; i += 3) {
        const y = points[i + 1] - py, z = points[i + 2] - pz;
        out[i] = points[i];
        out[i + 1] = py + c * y + s * z;
        out[i + 2] = pz - s * y + c * z;
      }
    },
  };
}
