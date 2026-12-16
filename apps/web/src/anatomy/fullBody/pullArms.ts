import { MathUtils, Matrix4, Vector3 } from 'three';
import { armChain, pivot, reflect, type ArmPose } from './armChain';
import { rad, shoulder } from './standingRig';

export type PullArm = ArmPose & {scapula:Matrix4;clavicle:Matrix4};

// Pivots fitted to the atlas through the deeper elbow bend of the pull-up.
const sternum = new Vector3(.014,1.320,.136);
const acromion = new Vector3(.143,1.348,.067);
const fit = {
  hinge:new Vector3(.211,1.0395,.0765),
  hingeAxis:new Vector3(1,-.06,.03).normalize(),
  wrist:new Vector3(.249,.807,.111),
  halfGrip:.345,
  wristAngle:10*rad,
};

export function pullArms(progress:number,straight=false) {
  const t = MathUtils.clamp(progress,0,1);
  const bend = straight ? 0 : t*(1+.75*(1-t));
  // A straight-arm pull lowers the shoulder girdle without drawing the
  // elbows down beside the trunk. Both paths start in the same hang.
  const elevation = straight ? 14*(1-.8*t) : 14*(1-bend);
  const upward = straight ? 10-2*t : 10*(1-bend);
  const clavicle = pivot(sternum,new Matrix4().makeRotationZ(elevation*rad));
  // Tilt the lower tip towards the outer ribs only as the blade rises.
  const tilt = -4*rad*((upward+elevation)/24)**3;
  const blade = new Matrix4().makeRotationZ(upward*rad).multiply(new Matrix4().makeRotationX(tilt));
  const scapula = clavicle.clone().multiply(pivot(acromion,blade));
  const socket = shoulder.clone().applyMatrix4(scapula);

  // The model moves behind a stationary bar. Leave room for the face to
  // pass behind the shaft as the elbows approach the ribs.
  const turn = (131+29*bend-16*bend**10)*rad;
  const z = .120+.115*(1-Math.cos(bend*Math.PI))/2;
  const arms = armChain(fit,socket,130*rad*bend,turn,{z});
  const left:PullArm = {...arms.left,clavicle,scapula};
  const right:PullArm = {...arms.right,clavicle:reflect(clavicle),scapula:reflect(scapula)};
  return {left,right,bar:arms.bar};
}
