import { MathUtils, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { ArmId, Radii } from './armProfiles';
import { bindSurface } from './bindSurface';
import type { ArmPose } from './armChain';

const linear = (v:number,a:number,b:number)=>MathUtils.clamp((v-a)/(b-a),0,1);
const smooth = MathUtils.smoothstep;
const identity = new Matrix4();
const paths = {
  scapula:['fixed','scapula',.075,1.28,.012],
  clavicle:['fixed','clavicle',.09,1.34,.085],
  upperPec:['clavicle','upper',.18,1.26,.085],
  shortHead:['scapula','upper',.163,1.316,.076],
  coracoid:['scapula','upper',.134,1.321,.103],
  shoulder:['scapula','upper',.163,1.316,.076],
  pec:['fixed','upper',.18,1.26,.085],
  cuff:['scapula','upper',.163,1.316,.076],
  front:['clavicle','upper',.163,1.316,.076],
  middle:['scapula','upper',.163,1.316,.076],
  back:['scapula','upper',.163,1.316,.076],
  medial:['upper','ulna',.211,1.04,.076],
  inside:['upper','ulna',.211,1.04,.076],
  elbow:['upper','ulna',.211,1.04,.076],
  square:['ulna','radius',.231,1.032,.072],
  flexor:['ulna','radius',.231,1.032,.072],
  twist:['ulna','radius',.231,1.032,.072],
  wrist:['radius','hand',.251,.807,.113],
} as const;
type MovingArm = ArmPose & Partial<Record<'scapula'|'clavicle',Matrix4>>;
export type Path = keyof typeof paths;
type Palette = Map<string,ReturnType<typeof arc>>;

// Interpolate rotations about a common anatomical pivot. The ends follow the
// two bones exactly while intermediate points keep their distance from the bend.
function arc(path:Path,side:number,t:number,motion:Motion) {
  const [a,b,x,y,z] = paths[path];
  const pivot = new Vector3(side*x,y,z);
  const start = new Vector3(), end = new Vector3(), offset = new Vector3();
  const q = new Quaternion(), r = new Quaternion();
  const matrix = new Matrix4();
  return {matrix,update(pose:MovingArm,depth:number) {
    const from = a==='fixed' ? identity : pose[a] ?? identity, to = pose[b] ?? identity;
    if (t===0 || t===1) return matrix.copy(t ? to : from);
    // Keep the shaft-side fibres aligned with the upper arm and concentrate
    // the rotation near the coracoid attachment.
    const turn = path==='coracoid' ? MathUtils.smoothstep(t,0,.045) : t;
    q.setFromRotationMatrix(from).slerp(r.setFromRotationMatrix(to),turn);
    start.copy(pivot).applyMatrix4(from).lerp(end.copy(pivot).applyMatrix4(to),t);
    const w = Math.sin(t*Math.PI);
    // Route deltoid fibres over the humeral head and clear the elbow and
    // forearm bones on the flexor side as the arm bends and pronates.
    if (path==='front' || path==='middle' || path==='back') {
      start.x += side*w*(path==='middle' ? .015 : .002);
      start.y += w*.014;
      start.z += w*(path==='front' ? .016 : path==='back' ? -.008 : .004);
    }
    if (path==='inside' || path==='medial') {
      const bend=depth*(1+.65*(1-depth));
      start.addScaledVector(offset.set(path==='medial' ? -.018*side : 0,0,path==='medial' ? .008 : .019).applyQuaternion(q),bend*w);
    }
    // Route the two coracoid muscles around the teres major in the
    // moving upper-arm frame. The endpoints retain their rigid transforms.
    if (path==='coracoid' || path==='shortHead') {
      if (path==='coracoid') {
        const mid = 4*depth*(1-depth);
        offset.set(-.013*side,0,.013-.010*depth-.006*mid);
      } else {
        const bend = MathUtils.smoothstep(depth,.35,.61);
        const top = MathUtils.smoothstep(depth,.84,1);
        offset.set(side*(-.009*bend-.012*top),-.013*MathUtils.smoothstep(depth,.7,.89),
          -.008*bend-.030*MathUtils.smoothstep(depth,.62,1));
      }
      start.addScaledVector(offset.applyQuaternion(r.setFromRotationMatrix(to)),w);
    }
    if (path==='square') start.addScaledVector(offset.set(0,0,.004).applyQuaternion(q),w);
    if (path==='flexor') start.addScaledVector(offset.set(-side*.006,0,.002).applyQuaternion(q),w);
    if (path==='pec') start.z += (.012+.010*depth)*w;
    motion.clearance?.(path,side,w,depth,start);
    matrix.makeRotationFromQuaternion(q);
    return matrix.setPosition(start.sub(offset.copy(pivot).applyMatrix4(matrix)));
  }};
}

function route<T>(label:string,area:string,p:Vector3,blend:(path:Path,t:number)=>T) {
  const {y,z} = p,x=Math.abs(p.x);
  if (area==='wrist-hand') return blend('wrist',1);
  if (area==='chest') return blend('pec',smooth(x-.6*z,.019,.115)*(1-smooth(y,1.29,1.33)));
  if (area==='shoulder') {
    if (label==='어깨세모근 빗장부분') return blend('front',linear(x-y,-1.18,-1.048));
    if (label==='어깨세모근 봉우리부분') return blend('middle',linear(x-y,-1.167,-1.062));
    if (label==='어깨세모근 가시부분') return blend('back',linear(x-y,-1.162,-1.070));
    if (label==='어깨밑근') return blend('shoulder',smooth(x+z,.213,.236));
    if (label==='큰원근') return blend('shoulder',linear(x+z,.144,.236));
    if (label==='작은원근') return blend('shoulder',linear(x+z,.209,.234));
    if (label==='가시아래근') return blend('shoulder',smooth(x+z,.195,.235));
    return blend('shoulder',smooth(x,.13,.174));
  }
  if (label.startsWith('위팔세갈래근')) {
    if (label==='위팔세갈래근 긴갈래' && y>1.16) return blend('shoulder',1-linear(y,1.16,1.275));
    // Concentrate the turn at the olecranon. Rotating the full belly
    // with the forearm pulls the triceps away from the humerus.
    return blend('elbow',(1-linear(y,1.052,1.113))**2);
  }
  if (label==='위팔두갈래근 긴갈래' && y>1.23) return blend('shoulder',smooth(x,.141,.166));
  if (label==='위팔두갈래근 짧은갈래' || label==='부리위팔근') return blend('shoulder',1-linear(y,1.216,1.315));
  if (label==='위팔근') return blend('inside',1-linear(y,1.025,1.082));
  if (label==='팔꿈치근') return blend('elbow',1-smooth(y,1.033,1.06));
  if (label==='위팔두갈래근 긴갈래') return y>1.025
    ? blend('inside',1-linear(y,1.025,1.088)) : blend('twist',1-smooth(y,1.005,1.016));
  if (label==='노쪽손목굽힘근' && y>=1) return blend('medial',1-linear(y,1,1.045));
  if (label==='위팔노근') return y>1 ? blend('inside',1-linear(y,1,1.088)) : blend('twist',1-smooth(y,.90,1));
  if (label==='원엎침근 위팔갈래') return y>1.005 ? blend('medial',1-linear(y,1.005,1.045)) : blend('twist',1-linear(y,.95,1.005));
  if (label==='네모엎침근') return blend('square',linear(x,.230,.248));
  if (label==='뒤침근') return y>1.019 ? blend('elbow',1-smooth(y,1.019,1.044)) : blend('twist',smooth(x,.222,.243)*(1-smooth(y,.985,1.019)));
  if (label==='자쪽손목폄근(일부)' || label.startsWith('자쪽손목굽힘근')) {
    if (y>.9) return blend('elbow',1-smooth(y,1,1.045));
    return blend('twist',1-smooth(y,.82,.9));
  }
  if (y<.824) return blend('wrist',1-smooth(y,.792,.818));
  if (label==='긴엄지굽힘근') return blend('twist',1);
  if (label==='깊은손가락굽힘근') return blend('flexor',1-smooth(y,.824,.99));
  if (y<1) return blend('twist',1-smooth(y,.875,1));
  return blend('elbow',1-smooth(y,1,1.055));
}

// Approximate belly centre lines in atlas millimetres. Taper the cross-section
// adjustment to zero at the attachments. These are mesh fits, not force data.
// Fractional changes in radius at extension, full bend and half bend
// fitted to maintain the supplied mesh volume along this arm path.
export type Profile = [x:number,y:number,z:number,u:number,v:number,w:number,
  extended:number,bent:number,mid:number];
function section([x,y,z,u,v,w]:Profile,side:number) {
  const start = new Vector3(x*side,y,z).multiplyScalar(.001);
  const line = new Vector3((u-x)*side,v-y,w-z).multiplyScalar(.001);
  return (p:Vector3)=>{
    const delta = p.clone().sub(start);
    const t = MathUtils.clamp(delta.dot(line)/line.lengthSq(),0,1);
    return delta.addScaledVector(line,-t).multiplyScalar(4*t*(1-t));
  };
}

type Motion = {
  profiles: Record<string,Profile>;
  fitStraight?:boolean;
  straightTop?:Record<string,number>;
  clearance?:(path:Path,side:number,w:number,depth:number,point:Vector3)=>void;
  sample?:(label:string,area:string,p:Vector3)=>[Path,number]|undefined;
};

function bind(mesh:Mesh,palette:Palette,motion:Motion) {
  const {area,label,side:direction} = mesh.userData;
  const side = direction==='left' ? 1 : -1;
  function blend(path:Path,t:number) {
    function get(index:number) {
      const key = path+index;
      let slot = palette.get(key);
      if (!slot) palette.set(key,slot=arc(path,side,index/32,motion));
      return slot.matrix;
    }
    const lo = Math.floor(t*32);
    return {start:get(lo),end:get(Math.min(32,lo+1)),mix:t*32-lo};
  }
  const profile = motion.profiles[label];
  const apply = bindSurface(mesh,{
    rigid:false,
    sample:point=>{
      const custom = motion.sample?.(label,area,point);
      return custom ? blend(...custom) : route(label,area,point,blend);
    },
    // The deep flexor spans the rotating forearm and the fixed hand grip.
    // Apply the extra curvature only between its two ends.
    offset:label==='깊은손가락굽힘근' ? p=>{
      const wrist = smooth(p.y,.805,.850)*(1-smooth(p.y,.86,.9));
      const mid = smooth(p.y,.85,.88)*(1-smooth(p.y,.89,.93));
      const elbow = smooth(p.y,.926,.965)*(1-smooth(p.y,.977,1.005));
      const inner = smooth(p.y,.903,.928)*(1-smooth(p.y,.928,.942));
      return new Vector3(side*(.014*wrist+.004*mid-.005*elbow),0,.006*wrist+.002*(mid+elbow)-.003*inner);
    } : profile ? section(profile,side) : undefined,
  });
  if (!profile) return ()=>apply(1);
  const [extended,bent,mid] = profile.slice(6);
  const top = motion.straightTop?.[label] ?? extended;
  const id = mesh.name.replace(/M$/,'') as ArmId;
  return (depth:number,straight:boolean,radii?:Radii)=>{
    const fitted = radii?.[id];
    if (!fitted && straight && !motion.fitStraight) return apply(MathUtils.lerp(extended,top,depth));
    const [a,b,c] = fitted ?? [extended,bent,mid];
    apply(MathUtils.lerp(a,b,depth)+4*(c-(a+b)/2)*depth*(1-depth));
  };
}

export function bindArmMuscles(meshes:Mesh[],motion:Motion) {
  const left:Palette = new Map(), right:Palette = new Map();
  const updates:ReturnType<typeof bind>[] = [];
  for (const mesh of meshes) {
    const {side,layer} = mesh.userData;
    if (layer!=='muscle' && layer!=='band') continue;
    updates.push(bind(mesh,side==='left' ? left : right,motion));
  }
  return (pose:{left:MovingArm;right:MovingArm},depth:number,straight=false,radii?:Radii)=>{
    for (const slot of left.values()) slot.update(pose.left,straight ? 0 : depth);
    for (const slot of right.values()) slot.update(pose.right,straight ? 0 : depth);
    for (const update of updates) update(depth,straight,radii);
  };
}
