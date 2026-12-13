import type { Vector3 } from 'three';

type HandModel = {
  pivot: Vector3;
  tipAt(elbow: number, wrist: number): Vector3;
};

export type HandSolution = {
  elbow: number;
  wrist: number;
  tip: Vector3;
  /** Distance in the model's YZ plane (mm). */
  error: number;
  reached: boolean;
};

const maxElbow = 75, maxWrist = 26, radians = Math.PI / 180;

// Both coordinates we invert (negative radius and heading) increase with wrist flexion.
function invert(value: (wrist: number) => number, target: number) {
  if (target <= value(0)) return 0;
  if (target >= value(maxWrist)) return maxWrist;
  let lo = 0, hi = maxWrist;
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2;
    if (value(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Right arm, palm up. Elbow flexion turns the entire forearm about -X. */
export function createHandIK(pose: HandModel) {
  const { y: py, z: pz } = pose.pivot;
  const first = pose.tipAt(0, 0);
  const start = Math.atan2(first.z - pz, py - first.y);
  function negativeRadius(wrist: number) {
    const tip = pose.tipAt(0, wrist);
    return -Math.hypot(py - tip.y, tip.z - pz);
  }
  function heading(wrist: number) {
    const tip = pose.tipAt(0, wrist);
    const delta = Math.atan2(tip.z - pz, py - tip.y) - start;
    return Math.atan2(Math.sin(delta), Math.cos(delta)) / radians;
  }

  let lastNegRadius = -Infinity, lastHeading = -Infinity;
  for (let w = 0; w <= maxWrist; w++) {
    const r = negativeRadius(w), a = heading(w);
    if (!(lastNegRadius < r && r < 0 && lastHeading < a && a + maxElbow < 180))
      throw Error('손목 굽힘에 따른 손끝 궤적을 확인할 수 없습니다.');
    lastNegRadius = r;
    lastHeading = a;
  }
  const half = (lastHeading + maxElbow) / 2;
  const axis = start + half * radians;
  const c = Math.cos(axis), s = Math.sin(axis);
  // Every reachable point is in front of this line. Extend the direction field
  // behind it continuously, including through the pivot and across atan2's cut.
  const minForward = -lastNegRadius * Math.cos(half * radians) * 0.9;

  function solve(y: number, z: number): HandSolution {
    const down = py - y, right = z - pz;
    const radius = Math.hypot(down, right);
    if (!Number.isFinite(radius)) throw Error('손 목표 좌표를 확인해 주세요.');
    const forward = Math.max(minForward, down * c + right * s);
    const relative = Math.atan2(right * c - down * s, forward) / radians;
    const direction = half + Math.max(-half, Math.min(half, relative));

    // Preserve direction first. With an elbow at its stop, use the most
    // flexed/extended wrist that can still point at the requested direction.
    let wrist = invert(negativeRadius, -radius);
    let elbow = direction - heading(wrist);
    if (elbow < 0 || elbow > maxElbow) {
      elbow = elbow < 0 ? 0 : maxElbow;
      wrist = invert(heading, direction - elbow);
    }
    const tip = pose.tipAt(elbow, wrist).clone();
    const error = Math.hypot(tip.y - y, tip.z - z);
    return { elbow, wrist, tip, error, reached: error <= 0.001 };
  }

  return { solve };
}

export type HandIK = ReturnType<typeof createHandIK>;
