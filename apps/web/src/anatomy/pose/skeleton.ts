import { MathUtils, Matrix4, Vector3 } from 'three';
import type { Surface } from '../atlas';
import { pivot } from '../fullBody/armChain';
import { ankle, hip, knee, shoulder, armLandmarks, acromion, sternum,
  digitPoints, radialHead, forearmAxis } from '../fullBody/landmarks';

// Rest-space transforms in atlas metres. Angles are independent of playback
// and camera. Limits bound this drawing, not an individual's range of motion.
export type Pose = Readonly<Record<string,number>>;
export type Side = Surface['side'];
export interface Axis {
  key:string; label:string; min:number; max:number; direction:Vector3;
}
export interface Joint {
  id:string; part:string; label:string; group:string; side:Side;
  parent?:Joint; center:Vector3; axes:Axis[];
}
export const joints:Joint[] = [];
export const byId=new Map<string,Joint>();
const mm=(x:number,y:number,z:number)=>new Vector3(x,y,z).multiplyScalar(.001);
const x=new Vector3(1,0,0), y=new Vector3(0,1,0), z=new Vector3(0,0,1);
const forward=x.clone().negate();
type Rotation=[string,number,number,Vector3];
function add(part:string,label:string,group:string,side:Side,parent:Joint|undefined,
  center:Vector3, ...rotations:Rotation[]) {
  const id=side ? side+'.'+part : part;
  const sign=side==='right' ? -1 : 1;
  const axes=rotations.map(([label,min,max,axis],i)=>({
    key:id+'.'+i,label,min,max,
    // Angular axes are axial vectors. Mirror the resulting rotation, not just X.
    direction:new Vector3(axis.x,sign*axis.y,sign*axis.z).normalize(),
  }));
  const joint:Joint={id,part,label,group,side,parent,axes,center:new Vector3(sign*center.x,center.y,center.z)};
  joints.push(joint);
  byId.set(id,joint);
  return joint;
}

function trunk(part:string,label:string,parent:Joint|undefined,center:Vector3,
  flex:number,extend:number,bend:number,turn:number) {
  return add(part,label,'몸통과 머리','',parent,center,
    ['앞뒤 기울기',-extend,flex,x],['옆 기울기',-bend,bend,z],['회전',-turn,turn,y]);
}
// Translation entries are world millimetres. The rest of Pose is in degrees.
export const travel=[
  {key:'offset.x',label:'좌우',min:-600,max:600},
  {key:'offset.y',label:'높이',min:-700,max:600},
  {key:'offset.z',label:'앞뒤',min:-700,max:700},
];
export const pelvis=trunk('pelvis','골반',undefined,mm(0,812,79),35,30,30,60);
const lumbar=trunk('lumbar','허리',pelvis,mm(0,909,73),40,20,20,12);
const chest=trunk('chest','등과 가슴',lumbar,mm(0,1070,85),20,15,20,35);
const neck=trunk('neck','목',chest,mm(0,1370,73),30,30,30,45);
const head=trunk('head','머리',neck,mm(0,1480,65),15,20,8,20);
const jaw=add('jaw','아래턱','몸통과 머리','',head,mm(0,1490,86),['입 벌리기',0,22,x]);

const digits=['검지','중지','약지','새끼손가락','엄지'];
const toes=['엄지발가락','둘째 발가락','셋째 발가락','넷째 발가락','새끼발가락'];
const toeBases=[[95,-55,188],[115,-56,185],[128,-59,178],[139,-61,166],[148,-63,151]] as const;
const handLabels=new Map<string,[number,number]>();
digits.forEach((name,i)=>{
  const parts=i===4 ? ['첫째 손허리뼈','엄지 첫마디뼈','엄지 끝마디뼈']
    : ['첫마디뼈','중간마디뼈','끝마디뼈'].map(p=>name+' '+p);
  parts.forEach((label,k)=>handLabels.set(label,[i,k]));
});
for (const side of ['right','left'] as const) {
  const limb=(part:string,label:string,parent:Joint,point:Vector3,...axes:Rotation[])=>
    add(part,label,'어깨와 팔',side,parent,point,...axes);
  const clavicle=limb('clavicle','빗장뼈',chest,sternum,['올림',-8,20,z],['앞으로',-15,15,y.clone().negate()]);
  const blade=limb('scapula','어깨뼈',clavicle,acromion,['위쪽 회전',-10,35,z],['기울기',-12,12,x]);
  const arm=limb('shoulder','어깨',blade,shoulder,['벌림',-10,140,z],['굽힘',-40,145,forward],
    ['회전',-60,65,armLandmarks.hinge.clone().sub(shoulder)]);
  const elbow=limb('elbow','팔꿈치',arm,armLandmarks.hinge,
    ['굽힘',0,130,armLandmarks.hingeAxis.clone().negate()]);
  const radius=limb('forearm','아래팔',elbow,radialHead,['엎침',0,150,forearmAxis]);
  const wrist=limb('wrist','손목',radius,armLandmarks.wrist,['굽힘',-55,60,forward],['옆 기울기',-25,15,z]);
  digits.forEach((label,i)=>add('finger'+i,label,'손가락',side,wrist,
    mm(...digitPoints[i][0].slice(0,3) as [number,number,number]),
    ['첫 관절',0,i===4?35:75,i===4?new Vector3(-1,1,0):forward],
    ['둘째 관절',0,85,forward],['끝 관절',0,55,forward]));

  const thigh=add('hip','엉덩관절','다리와 발',side,pelvis,hip,
    ['벌림',-15,50,z],['굽힘',-20,115,forward],['회전',-35,40,y]);
  const shin=add('knee','무릎','다리와 발',side,thigh,knee,['굽힘',0,130,x]);
  const foot=add('ankle','발목','다리와 발',side,shin,ankle,
    ['발등 굽힘',-40,25,forward],['안팎 기울기',-15,15,z]);
  toes.forEach((label,i)=>add('toe'+i,label,'발가락',side,foot,mm(...toeBases[i] as readonly [number,number,number]),
    ['굽힘',-35,35,x]));
}

export function opposite(joint:Joint) {
  return joint.side ? byId.get((joint.side==='right'?'left.':'right.')+joint.part)! : joint;
}
export function setAngle(pose:Pose,joint:Joint,index:number,value:number,mirror=false):Pose {
  const axis=joint.axes[index];
  if (!axis || !Number.isFinite(value)) return pose;
  const next={...pose};
  for (const target of mirror ? [joint,opposite(joint)] : [joint]) {
    const key=target.axes[index].key;
    if (value===0) delete next[key];
    else next[key]=MathUtils.clamp(value,axis.min,axis.max);
  }
  return next;
}

function digitPoint(j:Joint,i:number) {
  const [a,b,c]=digitPoints[Number(j.part.slice(-1))][i];
  return mm(j.side==='right'?-a:a,b,c);
}

// Preserve old free-pose pivots. Plantar flexion in the new floor fit
// uses the centre fitted to the trochlea in the atlas.
export const plantarCenter=(j:Joint)=>new Vector3(j.center.x,-.011,.068);
export function jointCenter(j:Joint,pose:Pose) {
  return pose.plantarFit && j.part==='ankle' && (pose[j.axes[0].key]??0)<0
    ?plantarCenter(j):j.center;
}

// Each frame describes an absolute transformation from the original GLB.
// A child inherits the entire parent transform, including the moving pivot.
export function localMatrix(j:Joint,pose:Pose,fraction=1) {
  const matrix=new Matrix4();
  if (j===pelvis) matrix.setPosition(mm(pose['offset.x']??0,pose['offset.y']??0,pose['offset.z']??0));
  const finger=j.part.startsWith('finger');
  j.axes.forEach((axis,i)=>{
    if (finger && i>fraction) return;
    const value=pose[axis.key]??0;
    if (!value) return;
    const angle=MathUtils.degToRad(value*(finger?1:fraction));
    matrix.multiply(pivot(finger?digitPoint(j,i):jointCenter(j,pose),new Matrix4().makeRotationAxis(axis.direction,angle)));
  });
  return matrix;
}
export function solvePose(pose:Pose) {
  const frames=new Map<Joint,Matrix4>();
  for (const joint of joints) {
    const local=localMatrix(joint,pose,joint.part.startsWith('finger')?2:1);
    if (joint.parent) local.premultiply(frames.get(joint.parent)!);
    frames.set(joint,local);
  }
  return frames;
}

export type Segment={joint:Joint; amount?:number};
export function segmentFor({label,area,side,layer}:Omit<Surface,'fit'>):Segment|undefined {
  if (layer!=='bone' && layer!=='disc') return;
  const paired=(part:string,amount?:number)=>{
    const joint=byId.get(side+'.'+part);
    if (joint) return {joint,amount};
  };
  switch(area) {
    case 'head': return {joint:label==='아래턱뼈'?jaw:head};
    case 'neck': return {joint:neck};
    case 'chest': case 'upper-back': return {joint:chest};
    case 'lower-back': return {joint:lumbar};
    case 'hip': return {joint:pelvis};
    case 'shoulder': return paired(label==='빗장뼈'?'clavicle':'scapula');
    case 'upper-arm': return paired('shoulder');
    case 'forearm': return paired(label==='노뼈'?'forearm':'elbow');
    case 'wrist-hand': {
      const finger=handLabels.get(label);
      return finger?paired('finger'+finger[0],finger[1]):paired('wrist');
    }
    case 'thigh': return paired('hip');
    case 'knee': return paired('knee',.5);
    case 'calf': return paired('knee');
    case 'ankle-foot': {
      const i=toes.findIndex(name=>label.startsWith(name+' '));
      return paired(i<0?'ankle':'toe'+i);
    }
  }
}
export function segmentMatrix({joint,amount}:Segment,pose:Pose,frames:ReturnType<typeof solvePose>) {
  if (amount===undefined) return frames.get(joint)!;
  const frame=localMatrix(joint,pose,amount).premultiply(frames.get(joint.parent!)!);
  if (joint.part==='knee') {
    // The patella follows the femoral surface. A constant half-angle alone
    // intersects both neighbours at rest and opens a 12 mm gap in flexion.
    // Radial fit in atlas mm, sampled through 0–130 degrees.
    const bend=pose[joint.axes[0].key]??0;
    const slide=1.7-.065*bend-.00032*bend*bend;
    frame.multiply(new Matrix4().makeTranslation(0,0,slide*.001));
  }
  return frame;
}
