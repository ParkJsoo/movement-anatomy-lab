import { MathUtils, Vector3 } from 'three';
import { armChain } from './armChain';
import { rad, shoulder } from './standingRig';

export type { ArmPose } from './armChain';

// Atlas metres, before the whole model is laid on the bench. +Y points
// towards the head and +Z away from the pad.
const fit = {
  hinge:new Vector3(.211,1.040,.076),
  hingeAxis:new Vector3(1,-.05,0).normalize(),
  wrist:new Vector3(.251,.807,.113),
  halfGrip:.38,
  wristAngle:18*rad,
};

export function benchArms(depth:number) {
  const t = MathUtils.clamp(depth,0,1);
  // Slow the elbow bend near the chest, where it moves the bar furthest.
  const bend = t*(1+.65*(1-t));
  // The atlas starts palm-forward. Most of the turn sets up the overhand
  // grip, with less than ten degrees of additional roll during the rep.
  const turn = (128+11*bend-1.7*bend**10)*rad;
  return armChain(fit,shoulder,114*rad*bend,turn,{y:1.185+.115*Math.cos(bend*Math.PI/2)});
}
