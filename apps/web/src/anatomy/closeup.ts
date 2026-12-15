import type { Bounds, Study } from './motion';
import type { CameraState } from './scene';

// Match both directions by clip ID, even if the catalog reverses their order.
// An authored starting angle takes precedence over these defaults.
export function recommendedView(study: Pick<Study, 'id' | 'initialView' | 'clips'>, variant: 0 | 1, compare: boolean) {
  if (study.initialView) return;
  const shoulder = study.id === 'shoulder-elevation';
  // Earlier trunk clips use the same names but lack the condition-specific viewing instructions.
  if (!shoulder && (study.id !== 'trunk-bending' || !study.clips.every(source => source.guide))) return;
  const clip = study.clips[variant].identity.clip;
  const other = study.clips[1 - variant].identity.clip;
  const forward = shoulder ? 'shoulder-forward-' : 'trunk-flexion-';
  const lateral = shoulder ? 'shoulder-side-' : 'trunk-side-';
  if (clip.startsWith(forward) && other.startsWith(lateral)) return compare ? 'right-front' : 'side';
  if (clip.startsWith(lateral) && other.startsWith(forward)) {
    if (compare) return 'right-front';
    return shoulder ? 'front' : 'back';
  }
}

// Fit both clips in one fixed right-front camera. A single merged box
// includes corners from unrelated structures and wastes narrow panes.
export function rightFrontCamera(parts: Bounds[], aspect: number, fov: number): CameraState {
  const scale = 1.07 / Math.tan(fov * Math.PI / 360);
  const k = Math.SQRT1_2;
  let left = -Infinity, right = -Infinity, top = -Infinity, bottom = -Infinity;
  let near = -Infinity, far = Infinity;
  // In camera axes each corner needs distance >= depth + projected offset
  // times scale. Balance opposing limits to find the shared target.
  for (const [min, max] of parts) {
    for (const x of [min[0], max[0]]) for (const z of [min[2], max[2]]) {
      const depth = (z - x) * k;
      const offset = (x + z) * k * scale / aspect;
      left = Math.max(left, depth - offset);
      right = Math.max(right, depth + offset);
      top = Math.max(top, depth + max[1] * scale);
      bottom = Math.max(bottom, depth - min[1] * scale);
      near = Math.max(near, depth);
      far = Math.min(far, depth);
    }
  }
  const u = (right - left) * aspect / (2 * scale);
  const y = (top - bottom) / (2 * scale);
  const eye = Math.max((right + left) / 2, (top + bottom) / 2, near + 2);
  const center = (near + far) / 2;
  return {
    position: [(u - eye) * k, y, (u + eye) * k],
    target: [(u - center) * k, y, (u + center) * k],
  };
}

const diagonal = ([min, max]: Bounds) => Math.hypot(...max.map((n,i) => n - min[i]));

// The knee studies also name long thigh muscles. Anchor their joint view
// at the patella, or the nearby attachment surfaces when bones are hidden.
export function jointAnchors(ids: string[]) {
  if (ids.includes('FJ3381')) return ['FJ3381'];
  const attachments = ids.filter(id => id === 'UM_ligament' || id === 'UM_quadricepsTendon');
  return attachments.length ? attachments : ids;
}

// Use a sphere around the shared selection. Both panes keep the same scale
// as the view turns. Leave context around small structures without losing
// tiny parts in a much larger study. These are framing ratios only.
export function closeupRadius(selection: Bounds, motion?: Bounds, detail = false) {
  const radius = diagonal(selection) / 2;
  const context = motion ? Math.min(diagonal(motion) * (detail ? .115 : .16), radius * (detail ? 3.5 : 5)) : 0;
  return Math.max(radius * 1.15, context);
}

// OrbitControls fires the same event for a turn, a zoom or a pan. Explicit
// panning/zooming takes control of framing. Turning keeps the close-up.
export function sameOrbit(a: CameraState, b: CameraState) {
  const distance = (c: CameraState) => Math.hypot(...c.position.map((x,i) => x - c.target[i]));
  return a.target.every((x,i) => Math.abs(x - b.target[i]) < 1e-6) && Math.abs(distance(a) - distance(b)) < 1e-6;
}

// Summarise the saved camera, including views rotated by hand.
export function cameraLabel(camera: CameraState) {
  const [x,y,z] = camera.position.map((n,i) => n - camera.target[i]);
  const length = Math.hypot(x,y,z);
  if (y > .9 * length) return '위에서';
  if (y < -.9 * length) return '아래에서';
  if (Math.abs(x) > .99 * length) return x > 0 ? '옆' : '반대쪽 옆';
  if (z > .99 * length) return '앞';
  if (z < -.95 * length) return '뒤';
  return z >= 0 ? '앞에서 비스듬히' : '뒤에서 비스듬히';
}
