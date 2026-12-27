import { Euler, MathUtils, Matrix4, Vector3 } from 'three';
import { pivot } from '../fullBody/armChain';
import { byId, localMatrix, pelvis, plantarCenter, setAngle, solvePose, type Joint, type Pose } from './skeleton';

export const floorY=-71;
export const maxLift=30;
const radians=Math.PI/180;
export const lower=(j:Joint)=>['다리와 발','발가락'].includes(j.group);
const left=byId.get('left.ankle')!;

// Forefoot axis fitted under the first metatarsal heads in the atlas.
export function shoe(lift:number) {
  return pivot(new Vector3(0,-.055,.188),new Matrix4().makeRotationX(lift*radians));
}
export function heelTravel(lift:number) {
  const a=plantarCenter(left);
  return a.clone().applyMatrix4(shoe(lift)).sub(a).multiplyScalar(1000);
}
const wrap=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n));
const angle=(v:Vector3)=>Math.atan2(v.z,v.y);

// Invert hip ZXY, knee X and ankle XZ for a specified rigid foot frame.
// The hip-to-ankle distance determines knee flexion. Roll then pitch align
// the two segments in the foot frame. Choose the forward-bending solution.
function leg(pose:Pose,foot:Joint,frame:Matrix4,plantar:boolean,resting:boolean) {
  const shin=foot.parent!,hip=shin.parent!;
  const a=plantar?plantarCenter(foot):foot.center;
  const f=shin.center.clone().sub(hip.center), t=a.clone().sub(shin.center);
  const root=localMatrix(pelvis,pose);
  const d=a.clone().applyMatrix4(frame).sub(hip.center.clone().applyMatrix4(root));
  d.applyMatrix4(frame.clone().setPosition(0,0,0).invert());
  const x=f.x+t.x;
  const c=(d.lengthSq()-x*x-f.y*f.y-f.z*f.z-t.y*t.y-t.z*t.z)/
    (2*Math.hypot(f.y,f.z)*Math.hypot(t.y,t.z));
  if (Math.abs(c)>1+1e-9 || d.x*d.x+d.y*d.y<x*x) return;
  const k=resting?0:Math.acos(MathUtils.clamp(c,-1,1))+wrap(angle(f)-angle(t));
  const alignedY=-Math.sqrt(d.x*d.x+d.y*d.y-x*x);
  const roll=wrap(Math.atan2(alignedY,x)-Math.atan2(d.y,d.x));
  const sum=t.applyAxisAngle(new Vector3(1,0,0),k).add(f);
  const pitch=wrap(k+Math.atan2(d.z,alignedY)-angle(sum));
  if (plantar!==(pitch< -1e-7)) return;
  const rotation=root.invert().multiply(frame).multiply(new Matrix4().makeRotationZ(-roll))
    .multiply(new Matrix4().makeRotationX(pitch-k));
  const e=new Euler().setFromRotationMatrix(rotation,'ZXY');
  const side=foot.side==='right'?-1:1;
  const values:[Joint,number[]][]=[[hip,[side*e.z,-e.x,side*e.y]],[shin,[k]],[foot,[pitch,side*roll]]];
  for (const [j,angles] of values) for(const [i,value] of angles.entries()) {
    const degrees=value/radians;
    if (degrees<j.axes[i].min-.00001 || degrees>j.axes[i].max+.00001) return;
    pose=setAngle(pose,j,i,Math.abs(degrees)<.00001?0:degrees);
  }
  return pose;
}

export function planted(pose:Pose,lift:number,locks:readonly string[],previous:Pose) {
  if (!Number.isFinite(lift)||lift<0||lift>maxLift) return;
  const frame=shoe(lift);
  const resting=Math.abs(pose['offset.x']??0)<1e-8 &&
    new Vector3(pose['offset.x']??0,pose['offset.y']??0,pose['offset.z']??0).distanceTo(heelTravel(lift))<1e-6 &&
    pelvis.axes.every(a=>!pose[a.key]);

  let q:Pose={...pose,plantarFit:1};
  for (const side of ['left','right']) {
    const foot=byId.get(side+'.ankle')!;
    const next=leg(q,foot,frame,false,resting)??leg(q,foot,frame,true,resting);
    if (!next) return;
    q=next;
    for(let i=0;i<5;i++) q=setAngle(q,byId.get(side+'.toe'+i)!,0,-lift);
  }
  for (const id of locks) {
    const j=byId.get(id)!;
    if (lower(j) && j.axes.some(a=>Math.abs((previous[a.key]??0)-(q[a.key]??0))>1e-6)) return;
  }
  return q;
}

export function validFloor(pose:Pose,lift:number) {
  if (pose.plantarFit!==1 || !Number.isFinite(lift) || lift<0 || lift>maxLift) return false;
  const frames=solvePose(pose),target=shoe(lift);
  return ['left','right'].every(side=>{
    const m=frames.get(byId.get(side+'.ankle')!)!;
    return m.elements.every((v,i)=>Math.abs(v-target.elements[i])<1e-6) &&
      [0,1,2,3,4].every(i=>Math.abs((pose[side+'.toe'+i+'.0']??0)+lift)<1e-6);
  });
}
