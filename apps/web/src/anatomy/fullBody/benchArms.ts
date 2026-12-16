import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { axis, center } from './barGrip';
import { rad, shoulder } from './standingRig';

// Atlas metres, before the whole model is laid on the bench. +Y points
// towards the head and +Z away from the pad. Solve the left arm, then mirror.
const hinge = new Vector3(.211,1.040,.076);
const hingeAxis = new Vector3(1,-.05,0).normalize();
const radialHead = new Vector3(.231,1.032,.072);
const forearmAxis = new Vector3(.240,.813,.117).sub(radialHead).normalize();
const wrist = new Vector3(.251,.807,.113);
const horizontal = new Vector3(-1,0,0);
const halfGrip = .38;
const mirror = new Matrix4().makeScale(-1,1,1);
const reflect = (matrix:Matrix4)=>mirror.clone().multiply(matrix).multiply(mirror);

export type ArmPose = {upper:Matrix4;ulna:Matrix4;radius:Matrix4;hand:Matrix4};

function pivot(point:Vector3,rotation:Matrix4) {
  return rotation.setPosition(point.clone().sub(point.clone().applyMatrix4(rotation)));
}

export function benchArms(depth:number) {
  const t = MathUtils.clamp(depth,0,1);
  // Slow the elbow bend near the chest, where it moves the bar furthest.
  const bend = t*(1+.65*(1-t));
  const ulna = pivot(hinge,new Matrix4().makeRotationAxis(hingeAxis,-114*rad*bend));
  // The atlas starts palm-forward. Most of the turn sets up the overhand
  // grip, with less than ten degrees of additional roll during the rep.
  const turn = (128+11*bend-1.7*bend**10)*rad;
  const radius = ulna.clone().multiply(pivot(radialHead,new Matrix4().makeRotationAxis(forearmAxis,turn)));

  // Solve wrist deviation so the shoulder-to-grip vector projects onto
  // the bar at a fixed width. Both hands keep their original closed grip.
  const hand = radius.clone().multiply(pivot(wrist,new Matrix4().makeRotationX(18*rad)));
  const {x,y} = shoulder.clone().applyMatrix4(hand.clone().invert()).sub(wrist);
  const projection = halfGrip-shoulder.x+center.clone().sub(wrist).dot(axis);
  const angle = Math.atan2(y,x)-Math.acos(projection/Math.hypot(x,y))-Math.atan2(axis.y,axis.x);
  hand.multiply(pivot(wrist,new Matrix4().makeRotationZ(angle)));

  // Align the shaft first. The remaining rotation about X lets the bar
  // descend towards the chest while the shoulder stays on its socket.
  const align = new Quaternion().setFromUnitVectors(axis.clone().transformDirection(hand),horizontal);
  const reach = center.clone().applyMatrix4(hand).sub(shoulder).applyQuaternion(align);
  const barY = 1.185+.115*Math.cos(bend*Math.PI/2);
  const dy = barY-shoulder.y;
  const dz = Math.sqrt(reach.y**2+reach.z**2-dy**2);
  const swing = Math.atan2(dz,dy)-Math.atan2(reach.z,reach.y);
  const upper = pivot(shoulder,new Matrix4().makeRotationX(swing).multiply(new Matrix4().makeRotationFromQuaternion(align)));
  ulna.premultiply(upper);
  radius.premultiply(upper);
  hand.premultiply(upper);
  return {
    left:{upper,ulna,radius,hand},
    right:{upper:reflect(upper),ulna:reflect(ulna),radius:reflect(radius),hand:reflect(hand)},
    bar:new Vector3(0,barY,shoulder.z+dz),
  };
}
