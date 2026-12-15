import type { Vec3 } from './content';
import { clipAt, matchingFrame, mergeBounds, type Bounds, type LoadedClips, type Study } from './motion';
import type { MotionScene } from './motionScene';

type Focus = NonNullable<MotionScene['closeup']>;

// Framing windows on the reviewed heel pair only. These ratios select
// camera targets, never cut the meshes or define anatomical landmarks.
function heightWindow(kind: Focus['kind'], id: string, xyz: Float32Array) {
  if (kind !== 'junction' && !(kind === 'insertion' && id === 'FJ1405')) return;
  let lo = Infinity, hi = -Infinity;
  for (let i = 1; i < xyz.length; i += 3) {
    lo = Math.min(lo, xyz[i]);
    hi = Math.max(hi, xyz[i]);
  }
  const span = hi - lo;
  if (kind === 'insertion') return [lo, lo + span / 3];
  return id === 'FJ1437' ? [lo, lo + span / 4] : [lo + span / 4, hi - span / 4];
}

// A camera follows the midpoint of the visible targets. Use the largest
// simultaneous span, not the union of the entire path or the maximum so far.
export function focusTrack(study: Study, clips: LoadedClips, variant: number, compare: boolean, focus: Focus) {
  const master = clipAt(clips, variant);
  const ids = new Set(focus.ids);
  const inputs = (compare ? [0, 1] : [variant]).map(index => {
    const clip = clipAt(clips, index);
    const parts = clip.structures.filter(s => ids.has(s.id));
    return { index, clip, parts };
  });
  // Do not multiply the work of decoding an unusually long or asymmetric
  // third-party pair. Such clips retain the current-frame viewer fallback.
  const count = inputs.reduce((n, input) => input.parts.reduce((m, s) => m + s.count, n), 0);
  if (!count || master.frameCount > 1024 || count * master.frameCount > 6_000_000) return;
  const scratch = new Map<number, Float32Array>();
  const centres: Vec3[] = [];
  let diameter = 0;
  for (let frame = 0; frame < master.frameCount; frame++) {
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    let bounds: Bounds = [lo, hi];
    for (const { index, clip, parts } of inputs) {
      const pose = index === variant ? frame : matchingFrame(study.clips[variant].starts,
        master.frameCount, study.clips[index].starts, clip.frameCount, frame);
      for (const part of parts) {
        let xyz = scratch.get(part.count);
        if (!xyz) {
          xyz = new Float32Array(part.count * 3);
          scratch.set(part.count, xyz);
        }
        clip.writeWorldPositions(part.id, pose, xyz);
        const range = heightWindow(focus.kind, part.id, xyz);
        for (let i = 0; i < xyz.length; i += 3) {
          if (range && (xyz[i+1] < range[0] || xyz[i+1] > range[1])) continue;
          for (let axis = 0; axis < 3; axis++) {
            lo[axis] = Math.min(lo[axis], xyz[i + axis]);
            hi[axis] = Math.max(hi[axis], xyz[i + axis]);
          }
        }
      }
    }
    if (focus.kind === 'support') {
      for (const { clip } of inputs) {
        for (const point of clip.supportReference ?? []) bounds = mergeBounds(bounds, [point, point]);
      }
    }
    const [min, max] = bounds;
    if (!Number.isFinite(min[0])) return;
    diameter = Math.max(diameter, Math.hypot(...max.map((v, i) => v - min[i])));
    centres.push(min.map((v, i) => (v + max[i]) / 2) as Vec3);
  }
  // focus() uses the centre and bounding sphere, independent of orbit angle.
  const half = diameter / (2 * Math.sqrt(3));
  return centres.map((point): Bounds => [point.map(v => v - half) as Vec3, point.map(v => v + half) as Vec3]);
}

// Own at most one path for the current clip pair. Switching a condition,
// master timeline or study creates a new tracker in the player.
export function createFocusTracker(study: Study, clips: LoadedClips, variant: number, compare: boolean) {
  let previous: Focus | undefined;
  let track: Bounds[] | undefined;
  return (focus: Focus, frame: number) => {
    if (!previous || previous.kind !== focus.kind || previous.ids.length !== focus.ids.length ||
        previous.ids.some((id, index) => focus.ids[index] !== id)) {
      track = focusTrack(study, clips, variant, compare, focus);
      previous = focus;
    }
    return track?.[frame];
  };
}
