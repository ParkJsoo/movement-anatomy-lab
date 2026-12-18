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
  const elevation = straight ? 14-12.5*t : 14*(1-bend);
  // Let the clavicle lower first, then unwind the blade around the
  // acromion as the elbows approach the trunk.
  const upward = straight ? 4*(1-.2*t) : (4+8*bend)*(1-bend);
  const clavicle = pivot(sternum,new Matrix4().makeRotationZ(elevation*rad)
    .multiply(new Matrix4().makeRotationY(2*rad*elevation/14)));
  // Atlas fit around the acromion. Turn the medial border clear of the
  // ribs as the inferior angle tilts towards them in the overhead hang.
  const overhead = straight ? 1-.55*t : 1-bend;
  const blade = new Matrix4().makeRotationZ(upward*rad)
    .multiply(new Matrix4().makeRotationY(-4*rad*overhead))
    .multiply(new Matrix4().makeRotationX(-8*rad*overhead**3));
  const scapula = clavicle.clone().multiply(pivot(acromion,blade));
  const socket = shoulder.clone().applyMatrix4(scapula);

  // Ease forearm rotation earlier so the fixed grip doesn't draw the
  // upper arm back up just before the chin clears the bar.
  const turn = (131+29*bend-16*bend**6)*rad;
  // Move behind the fixed shaft to leave clearance for the face.
  const z = .120+.115*(1-Math.cos(bend*Math.PI))/2;
  const arms = armChain(fit,socket,130*rad*bend,turn,{z});
  const left:PullArm = {...arms.left,clavicle,scapula};
  const right:PullArm = {...arms.right,clavicle:reflect(clavicle),scapula:reflect(scapula)};
  return {left,right,bar:arms.bar};
}
