import { Vector2, Vector3, type OrthographicCamera } from 'three';
import type { ElbowPose } from './elbowPose';
import type { WristPath } from './wristPath';

export interface ExtraPath {
  kind: 'turn' | 'deviation';
  min: number;
  max: number;
  pivot: Vector3;
  axis: Vector3;
  wrist: Vector3;
  handleAt(degrees: number): Vector3;
  write(id: string, degrees: number, out: Float32Array): void;
}
export type JointPath = ElbowPose | WristPath | ExtraPath;

export function bounds(pose: JointPath) {
  if ('kind' in pose) return {min: pose.min, max: pose.max};
  if ('limit' in pose) return {min: -pose.limit, max: pose.limit};
  return {min: 0, max: 75};
}

// Neither the ulna's long axis nor the sliding carpus follows the elbow
// hinge in screen space. Measure the projected handle itself. If the arc
// doubles back, ask for another view instead of guessing a second angle.
export function projectedPath(pose: ExtraPath, camera: OrthographicCamera, width: number, height: number) {
  if (!(width > 0 && height > 0)) return null;
  const {min,max} = pose;
  const project = (degrees: number) => {
    const p = pose.handleAt(degrees).clone().project(camera);
    return new Vector2(p.x * width / 2, -p.y * height / 2);
  };
  const start = project(min), chord = project(max).sub(start);
  const length = chord.length();
  if (!(length >= 14)) return null;
  const unit = chord.normalize();
  const at = (a: number) => project(a).sub(start).dot(unit);
  let previous = 0;
  for (let i = 1; i <= 32; i++) {
    const next = at(min + (max-min)*i/32);
    if (!(next - previous > length/320)) return null;
    previous = next;
  }
  return (origin: Vector2, angle: number, change: (degrees:number)=>void) => {
    // Pointer tracking reuses its Vector2 in subsequent moves.
    const grab = at(angle), offset = origin.dot(unit);
    return (pointer:Vector2) => {
      const position = grab + (pointer.dot(unit)-offset);
      if (!Number.isFinite(position)) return;
      if (position <= 1e-7) return change(min);
      if (position >= length-1e-7) return change(max);
      if (Math.abs(position-at(0)) < 1e-7) return change(0);
      let lo = min, hi = max;
      for (let i=0; i<26; i++) {
        const mid=(lo+hi)/2;
        if (at(mid)<position) lo=mid;
        else hi=mid;
      }
      change((lo+hi)/2);
    };
  };
}
