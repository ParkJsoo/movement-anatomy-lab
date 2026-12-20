import { MathUtils, Matrix4, Vector3 } from 'three';
import { armChain, pivot, reflect } from './armChain';
import { rad, shoulder } from './standingRig';

export type { ArmPose } from './armChain';
export type BenchArm = ReturnType<typeof benchArms>['left'];

// Display pivots fitted to this atlas, shared with the overhead arm model.
const sternum = new Vector3(.014,1.320,.136);
const acromion = new Vector3(.143,1.348,.067);

// Atlas metres, before the whole model is laid on the bench. +Y points
// towards the head and +Z away from the pad.
// Clear the overlap between the atlas clavicle and manubrium in this
// supine setup. Rotate about the lateral end so both segments still meet.
const base = new Matrix4().makeTranslation(.0035,0,0);
const clavicleRest = base.clone().multiply(pivot(acromion,new Matrix4().makeRotationZ(-2.5*rad)));
const joint = sternum.clone().applyMatrix4(clavicleRest);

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
  // A mobile flat press. The pad supports the thorax while the outer
  // clavicle and blade follow the reach, mostly near elbow extension.
  const reach = (1-t)*(1-.4*t);
  const swing = pivot(joint,new Matrix4().makeRotationY(-6*rad*reach)
    .multiply(new Matrix4().makeRotationZ(1.5*rad*reach)));
  const clavicle = swing.clone().multiply(clavicleRest);
  const blade = new Matrix4().makeRotationZ(3*rad*reach)
    .multiply(new Matrix4().makeRotationY(-1.5*rad*reach));
  const scapula = swing.multiply(base).multiply(pivot(acromion,blade));
  // Solve both arms from the new socket before placing the bar. Moving
  // the shoulder after this solve would slide the hands along the shaft.
  const socket = shoulder.clone().applyMatrix4(scapula);
  const arms = armChain(fit,socket,115.7*rad*bend,turn,{y:1.185+.115*Math.cos(bend*Math.PI/2)});
  return {
    left:{...arms.left,clavicle,scapula},
    right:{...arms.right,clavicle:reflect(clavicle),scapula:reflect(scapula)},
    bar:arms.bar,
  };
}
