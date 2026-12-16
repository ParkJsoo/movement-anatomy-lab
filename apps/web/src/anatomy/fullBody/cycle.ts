import { MathUtils } from 'three';
import type { MotionControl } from './types';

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

export function barControl(height:(progress:number)=>number):MotionControl {
  return heightControl(height,'바벨');
}

export function heightControl(height:(progress:number)=>number,part:string,action="높이 조절"):MotionControl {
  const {travel,drag} = verticalTravel(height);
  const move = (phase:number,delta:number)=>delta ? phaseAt(drag(cycle(phase),delta),phase) : phase;
  return {
    axis:'y',part,label:part+'을 위아래로 끌어 '+action,
    travel,drag:move,
    step:(phase,direction)=>move(phase,direction*.05),
    toggle:phase=>cycle(phase)>.5 ? 0 : .5,
  };
}
