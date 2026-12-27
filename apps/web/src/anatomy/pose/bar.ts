import { Matrix4, Vector3 } from 'three';
import { reflect } from '../fullBody/armChain';
import { gripFingers } from '../fullBody/barGrip';
import { pullArms, type PullArm } from '../fullBody/pullArms';
import { byId, joints, segmentMatrix, solvePose, type Joint, type Pose, type Segment } from './skeleton';
import type { Posture, Result } from './support';

export type Bar={grip:number; pull:number};
const segments:Record<string,keyof PullArm>={
  clavicle:'clavicle', scapula:'scapula', shoulder:'upper', elbow:'ulna', forearm:'radius', wrist:'hand',
};
const torso=['pelvis','lumbar','chest'].map(id=>byId.get(id)!);
export const controlled=(j:Joint)=>torso.includes(j)||j.part.startsWith('finger')||Object.hasOwn(segments,j.part);
export function canHang(s:Posture) {
  return s.floor===undefined && !s.supports.length && !s.locked.some(id=>controlled(byId.get(id)!))
    && torso.every(j=>j.axes.every(a=>!s.pose[a.key]));
}

export function setBar(s:Posture):Result {
  if(s.bar) return {state:{...s,bar:undefined},limited:false};
  if (!canHang(s)) return {state:s,limited:true};
  return {state:{...s,bar:{grip:100,pull:0}},limited:false};
}
export function changeBar(s:Posture,key:keyof Bar,value:number):Result {
  if (!s.bar || (key==='pull' && s.bar.grip<100) || (key==='grip' && s.bar.pull>0) ||
      !Number.isFinite(value) || value<0 || value>100) return {state:s,limited:true};
  return {state:{...s,bar:{...s.bar,[key]:value}},limited:false};
}
const start=pullArms(0).bar;
export const displacement=(pull:number)=>start.clone().sub(pullArms(pull/100).bar);
export const bodyRise=(pull:number)=>displacement(pull).y*1000;
export function pullForRise(y:number) {
  let lo=0,hi=100;
  while (hi-lo>1) {
    const mid=(lo+hi)>>1;
    if (bodyRise(mid)<y) lo=mid;
    else hi=mid;
  }
  return Math.abs(bodyRise(lo)-y)<Math.abs(bodyRise(hi)-y)?lo:hi;
}
export const shaft=(q:Pose)=>start.clone().multiplyScalar(1000).add(new Vector3(q['offset.x']??0,q['offset.y']??0,q['offset.z']??0));

// The bar drives the shoulder girdles and arms while the rest of the skeleton
// keeps its editable local angles. No baked deformation of the shared atlas.
export function poseScene(s:Posture) {
  const frames=solvePose(s.pose);
  if (!s.bar) return {frames,matrix:(segment:Segment)=>segmentMatrix(segment,s.pose,frames)};
  const pull=pullArms(s.bar.pull/100);
  const grip=gripFingers(s.bar.grip/100);
  const rise=new Matrix4().makeTranslation(start.clone().sub(pull.bar));
  const origin=rise.clone().multiply(frames.get(byId.get('pelvis')!)!);
  for(const j of joints) {
    const arm=j.side==='right'?pull.right:pull.left;
    if (Object.hasOwn(segments,j.part)) frames.set(j,origin.clone().multiply(arm[segments[j.part]]));
    else frames.get(j)!.premultiply(rise);
  }
  function matrix(segment:Segment) {
    const {joint,amount}=segment;
    if (!joint.part.startsWith('finger')) return segmentMatrix(segment,s.pose,frames);
    const finger=grip[Number(joint.part.at(-1))][amount!].matrix;
    return frames.get(joint.parent!)!.clone().multiply(joint.side==='right'?reflect(finger):finger);
  }
  return {frames,matrix};
}
