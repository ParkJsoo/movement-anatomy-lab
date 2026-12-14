import type { Vec3 } from './content';
import { clipAt, matchingFrame, mergeBounds, type Bounds, type LoadedClips, type MotionClip, type Study } from './motion';

// The two ends of the foot are distinct from the virtual ground reference.
export const footAnchors = ['FJ3360', 'FJ3192'] as const;
export const squatViews = [
  { label: '전체 자세', target: null },
  { label: '큰볼기근', target: 'FJ1418' },
  { label: '무릎 앞', target: 'FJ3381' },
  { label: '발 지지', target: footAnchors[0] },
] as const;
export type SquatTarget = typeof squatViews[number]['target'];

export function supportsSquatViews(study: Study, clips: MotionClip[]) {
  if (study.id !== 'squat' || !clips.length || !study.focusStructures?.includes('FJ3381')) return false;
  return clips.every(clip => {
    const has = (id: string, layer: string) => clip.structures.some(s => s.id === id && s.layer === layer);
    return clip.supportReference && footAnchors.every(id => has(id, 'bones')) &&
      has('FJ1418', 'superficial') && has('FJ3381', 'bones') && has('FJ3152', 'bones') &&
      has('UM_quadricepsTendon', 'tendons') && has('UM_ligament', 'ligaments');
  });
}

// Frame the widest synchronized pair once. A running maximum leaves the
// muscle smaller on the way up than it was at the same pose on the way down.
export function hipFraming(study: Study, clips: LoadedClips, variant: number, compare: boolean) {
  const master = clipAt(clips, variant);
  const inputs = (compare ? [0, 1] : [variant]).map(index => {
    const clip = clipAt(clips, index);
    const muscle = clip.structures.find(s => s.id === 'FJ1418')!;
    return { index, clip, xyz: new Float32Array(muscle.count * 3) };
  });
  let diameter = 0;
  const centres: Vec3[] = [];
  for (let frame = 0; frame < master.frameCount; frame++) {
    const [min, max] = inputs.map(({ index, clip, xyz }): Bounds => {
      const pose = index === variant ? frame : matchingFrame(study.clips[variant].starts,
        master.frameCount, study.clips[index].starts, clip.frameCount, frame);
      clip.writeWorldPositions('FJ1418', pose, xyz);
      const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < xyz.length; i += 3) {
        for (let axis = 0; axis < 3; axis++) {
          lo[axis] = Math.min(lo[axis], xyz[i + axis]);
          hi[axis] = Math.max(hi[axis], xyz[i + axis]);
        }
      }
      return [lo, hi];
    }).reduce(mergeBounds);
    diameter = Math.max(diameter, Math.hypot(...max.map((v, i) => v - min[i])));
    centres.push(min.map((v, i) => (v + max[i]) / 2) as Vec3);
  }
  // focus() uses the centre and bounding sphere, independent of orbit angle.
  const half = diameter / (2 * Math.sqrt(3));
  return centres.map((point): Bounds => [point.map(v => v - half) as Vec3, point.map(v => v + half) as Vec3]);
}
