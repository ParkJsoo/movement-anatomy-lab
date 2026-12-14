import { Vector3 } from 'three';
import { center, interpolate } from './angularSamples';
import { sameIdentity, type MotionClip, type Study } from './motion';
import { elbows, matchesElbow } from './elbowEditions';

const fixed = new Set(['FJ3384', 'FJ3362', 'FJ3368']);
const muscles = new Set(['FJ1478', 'FJ1512', 'FJ1486', 'FJ1487', 'FJ1477']);
const ulna = 'FJ3391';
const lunate = 'FJ3374';
const peak = 48;
const radians = Math.PI / 180;
const limit = 75;

export function supportsElbow(study: Study): boolean {
  return study.id === 'elbow-flexion' && elbows.some(pair => matchesElbow(study.clips[0], pair.palm));
}

export function supportsNeutral(study: Study): boolean {
  return study.id === 'elbow-flexion' && elbows.some(pair =>
    matchesElbow(study.clips[0], pair.palm) && matchesElbow(study.clips[1], pair.thumb));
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

export type ElbowPose = ReturnType<typeof createElbowPose>;

// Called separately after the corresponding source and file hash checks.
export function createElbowPose(clip: MotionClip) {
  const invalid = '직접 움직일 수 있는 오른쪽 팔꿈치 자료가 아닙니다.';
  const sizes = new Map(clip.structures.map(s => [s.id, s.count * 3]));
  const edition = elbows.flatMap(pair => [pair.palm, pair.thumb])
    .find(item => sameIdentity(clip.identity, item.identity));
  if (!edition || clip.frameCount !== 121 ||
      clip.structures.length !== 37 || sizes.size !== 37 || sizes.get('FJ1478') !== edition.count * 3 ||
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
