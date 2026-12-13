import { Vector2, Vector3, type OrthographicCamera } from 'three';
import type { WristPose } from './wristPose';

export type WristPath = ReturnType<typeof wristPath>;

// These two checked clips share topology and the entire neutral surface.
// A signed coordinate selects a clip. No vertices blend across the seam.
export function wristPath(flex: WristPose, extend: WristPose) {
  if (flex.limit !== extend.limit || !flex.wrist.equals(extend.wrist) ||
      !flex.pivot.equals(extend.pivot) || flex.axis.x >= 0 || flex.axis.dot(extend.axis) > -.99999)
    throw Error('두 손목 자세의 방향과 기준점을 확인해 주세요.');

  const poseAt = (signed: number) => signed < 0 ? extend : flex;
  return {
    pivot: flex.pivot, axis: flex.axis, wrist: flex.wrist, limit: flex.limit,
    angleAt(frame: number, variant: 0 | 1) {
      if (variant === 0) return flex.angleAt(frame);
      const degree = extend.angleAt(frame);
      return degree === 0 ? 0 : -degree;
    },
    handleAt(signed: number) {
      return poseAt(signed).handleAt(Math.abs(signed));
    },
    write(id: string, signed: number, out: Float32Array) {
      poseAt(signed).write(id, Math.abs(signed), out);
    },
  };
}

export function wristFlat(pose: WristPath, camera: OrthographicCamera): boolean {
  return Math.abs(camera.getWorldDirection(new Vector3()).dot(pose.axis)) < .24;
}

export function wristDrag(
  pose: WristPath, camera: OrthographicCamera, rect: DOMRect, origin: Vector2,
  angle: number, setAngle: (a: number) => void,
): ((p: Vector2) => void) | null {
  if (wristFlat(pose, camera) || rect.width <= 0 || rect.height <= 0) return null;
  const project = (point: Vector3) => {
    const q = point.clone().project(camera);
    return new Vector2(q.x * rect.width / 2, -q.y * rect.height / 2);
  };

  // Discard motion along the projected neutral radius. Across the checked
  // range the perpendicular component increases along the actual hand path,
  // even when an oblique view makes the nearest point on the arc ambiguous.
  const radius = pose.wrist.clone().sub(pose.pivot).projectOnPlane(pose.axis);
  const center = pose.wrist.clone().sub(radius);
  const radial = project(pose.wrist).sub(project(center));
  const direction = new Vector2(-radial.y, radial.x).normalize();
  const zero = project(pose.wrist);
  const position = (degree: number) => project(pose.handleAt(degree)).sub(zero).dot(direction);
  if (position(pose.limit) < 0) direction.negate();
  const min = position(-pose.limit), max = position(pose.limit);
  if (!(min < 0 && max > 0)) return null;

  // Measure from the initial grab, including when dragging a muscle. Keep
  // overshoot outside the arc so reversing to the grab restores the pose.
  const start = position(angle), offset = origin.dot(direction);
  return p => {
    const value = start + (p.dot(direction) - offset);
    if (!Number.isFinite(value)) return;
    if (value <= min) return setAngle(-pose.limit);
    if (value >= max) return setAngle(pose.limit);
    if (Math.abs(value) < 1e-8) return setAngle(0);
    let low = value < 0 ? -pose.limit : 0, high = value < 0 ? 0 : pose.limit;
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (position(middle) < value) low = middle;
      else high = middle;
    }
    setAngle((low + high) / 2);
  };
}
