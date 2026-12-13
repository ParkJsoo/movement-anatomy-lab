import { Vector3, type OrthographicCamera } from 'three';

type Pixel = [number, number];
export type AtlasAnchors = { elbow: Pixel; wrist: Pixel };

// Display points in body.glb's world millimetres, not biomechanical axes.
// From the front each ray crosses both an arm muscle and its underlying bone.
const elbow = new Vector3(-215, 1040, 78);
const wrist = new Vector3(-259, 810, 119);

export function projectJoints(camera: OrthographicCamera, width: number, height: number,
  visible: ReadonlySet<string>): AtlasAnchors | null {
  if (width <= 0 || height <= 0 ||
    (!visible.has('FJ3368') && !visible.has('FJ1486')) ||
    (!visible.has('FJ3349') && !visible.has('FJ1496'))) return null;
  // A side or rear view can hide the landmarks. Dock the actions instead.
  if (camera.getWorldDirection(new Vector3()).z > -0.999) return null;
  function pixel(point: Vector3): Pixel | null {
    const { x, y, z } = point.clone().project(camera);
    if (!(Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= 1)) return null;
    return [Math.round((x + 1) * width / 2), Math.round((1 - y) * height / 2)];
  }
  const arm = pixel(elbow);
  const hand = pixel(wrist);
  return arm && hand ? { elbow: arm, wrist: hand } : null;
}
