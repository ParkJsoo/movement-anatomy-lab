import { MathUtils } from 'three';

export function cycle(phase:number) {
  return (1 - Math.cos(2 * Math.PI * MathUtils.clamp(phase,0,1))) / 2;
}

// Invert the easing on the same leg of the movement.
export function phaseAt(depth:number, phase:number) {
  const t = Math.acos(1-2*Math.max(0,Math.min(depth,1)))/(2*Math.PI);
  return phase>.5 ? 1-t : t;
}

// Solve for the displayed height on any monotone path. A positive drag is
// down on screen, whether the cycle starts at the top or at the bottom.
export function verticalTravel(height:(progress:number)=>number) {
  const start = height(0), end = height(1);
  const travel = Math.abs(end-start);
  const ascending = end>start;
  function drag(progress:number, displacement:number) {
    if (!displacement) return progress;
    const target = height(progress)-displacement*travel;
    if (target>=Math.max(start,end)) return ascending ? 1 : 0;
    if (target<=Math.min(start,end)) return ascending ? 0 : 1;
    let low=0, high=1;
    for (let i=0;i<16;i++) {
      const mid = (low+high)/2;
      if ((height(mid)<target)===ascending) low=mid;
      else high=mid;
    }
    return (low+high)/2;
  }
  return {travel,drag};
}
