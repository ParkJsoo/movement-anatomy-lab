import { Matrix4, Quaternion, Vector3 } from 'three';
import { axis, center } from './barGrip';
import { shoulder } from './standingRig';

export type ArmPose = {upper:Matrix4;ulna:Matrix4;radius:Matrix4;hand:Matrix4};

type ArmFit = {
  hinge:Vector3; hingeAxis:Vector3; wrist:Vector3;
  halfGrip:number; wristAngle:number;
};

// Left atlas in metres. Reflect the complete matrices for the right arm.
const radialHead = new Vector3(.231,1.032,.072);
const forearmAxis = new Vector3(.240,.813,.117).sub(radialHead).normalize();
const horizontal = new Vector3(-1,0,0);
const mirror = new Matrix4().makeScale(-1,1,1);
export const reflect = (matrix:Matrix4)=>mirror.clone().multiply(matrix).multiply(mirror);

export function pivot(point:Vector3,rotation:Matrix4) {
  return rotation.setPosition(point.clone().sub(point.clone().applyMatrix4(rotation)));
}

// The caller chooses either the height or the forward distance of the bar.
// The other coordinate follows from the reach of this particular arm pose.
export function armChain(fit:ArmFit,socket:Vector3,flexion:number,turn:number,bar:{y:number}|{z:number}) {
  const {hinge,hingeAxis,wrist,halfGrip,wristAngle} = fit;
  const ulna = pivot(hinge,new Matrix4().makeRotationAxis(hingeAxis,-flexion));
  const radius = ulna.clone().multiply(pivot(radialHead,new Matrix4().makeRotationAxis(forearmAxis,turn)));

  // Solve wrist deviation so the shoulder-to-grip vector projects onto
  // the bar at a fixed width. Both hands keep their original closed grip.
  const hand = radius.clone().multiply(pivot(wrist,new Matrix4().makeRotationX(wristAngle)));
  const {x,y} = shoulder.clone().applyMatrix4(hand.clone().invert()).sub(wrist);
  const projection = halfGrip-socket.x+center.clone().sub(wrist).dot(axis);
  const angle = Math.atan2(y,x)-Math.acos(projection/Math.hypot(x,y))-Math.atan2(axis.y,axis.x);
  hand.multiply(pivot(wrist,new Matrix4().makeRotationZ(angle)));

  // Align the shaft first. Only rotation about X is free after alignment.
  const align = new Quaternion().setFromUnitVectors(axis.clone().transformDirection(hand),horizontal);
  const reach = center.clone().applyMatrix4(hand).sub(shoulder).applyQuaternion(align);
  const remaining = (offset:number)=>Math.sqrt(reach.y**2+reach.z**2-offset**2);
  const dy = 'y' in bar ? bar.y-socket.y : remaining(bar.z-socket.z);
  const dz = 'z' in bar ? bar.z-socket.z : remaining(bar.y-socket.y);
  const swing = Math.atan2(dz,dy)-Math.atan2(reach.z,reach.y);
  const upper = new Matrix4().makeRotationX(swing).multiply(new Matrix4().makeRotationFromQuaternion(align));
  upper.setPosition(socket.clone().sub(shoulder.clone().applyMatrix4(upper)));
  ulna.premultiply(upper);
  radius.premultiply(upper);
  hand.premultiply(upper);
  return {
    left:{upper,ulna,radius,hand},
    right:{upper:reflect(upper),ulna:reflect(ulna),radius:reflect(radius),hand:reflect(hand)},
    bar:new Vector3(0,socket.y+dy,socket.z+dz),
  };
}
