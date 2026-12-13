import type { Bounds } from './motion';
import type { CameraState } from './scene';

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
