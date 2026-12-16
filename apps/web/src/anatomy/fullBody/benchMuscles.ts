import { MathUtils, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { bindSurface } from './bindSurface';
import type { ArmPose, benchArms } from './benchArms';

const linear = (v:number,a:number,b:number)=>MathUtils.clamp((v-a)/(b-a),0,1);
const smooth = MathUtils.smoothstep;
const identity = new Matrix4();
const paths = {
  shoulder:['fixed','upper',.163,1.316,.076],
  pec:['fixed','upper',.18,1.26,.085],
  front:['fixed','upper',.163,1.316,.076],
  middle:['fixed','upper',.163,1.316,.076],
  back:['fixed','upper',.163,1.316,.076],
  medial:['upper','ulna',.211,1.04,.076],
  inside:['upper','ulna',.211,1.04,.076],
  elbow:['upper','ulna',.211,1.04,.076],
  square:['ulna','radius',.231,1.032,.072],
  flexor:['ulna','radius',.231,1.032,.072],
  twist:['ulna','radius',.231,1.032,.072],
  wrist:['radius','hand',.251,.807,.113],
} as const;
type Path = keyof typeof paths;
type Palette = Map<string,ReturnType<typeof arc>>;

// Interpolate rotations about a common anatomical pivot. The ends follow the
// two bones exactly while intermediate points keep their distance from the bend.
function arc(path:Path,side:number,t:number) {
  const [a,b,x,y,z] = paths[path];
  const pivot = new Vector3(side*x,y,z);
  const start = new Vector3(), end = new Vector3(), offset = new Vector3();
  const q = new Quaternion(), r = new Quaternion();
  const matrix = new Matrix4();
  return {matrix,update(pose:ArmPose,depth:number) {
    const from = a==='fixed' ? identity : pose[a], to = pose[b];
    if (t===0 || t===1) return matrix.copy(t ? to : from);
    q.setFromRotationMatrix(from).slerp(r.setFromRotationMatrix(to),t);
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
    if (path==='square') start.addScaledVector(offset.set(0,0,.004).applyQuaternion(q),w);
    if (path==='flexor') start.addScaledVector(offset.set(-side*.006,0,.002).applyQuaternion(q),w);
    if (path==='pec') start.z += (.012+.010*depth)*w;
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
type Profile = [x:number,y:number,z:number,u:number,v:number,w:number,
  extended:number,bent:number,mid:number];
const profiles:Record<string,Profile> = {
  '큰가슴근 빗장부분':[90,1326,120,181,1257,90,0.267,-0.137,-0.04],
  '큰가슴근 복장갈비부분':[65,1240,184,177,1260,89,0.052,-0.082,-0.031],
  '큰가슴근 배부분':[78,1120,202,170,1262,88,0.054,-0.243,-0.137],
  '어깨세모근 빗장부분':[148,1341,102,186,1226,82,0.559,-0.099,0.079],
  '어깨세모근 봉우리부분':[166,1340,64,212,1221,72,0.388,0.235,0.345],
  '어깨세모근 가시부분':[157,1326,31,206,1228,55,-0.204,0.272,-0.082],
  '위팔세갈래근 가쪽갈래':[213,1053,46,199,1248,45,0,-0.057,-0.039],
  '위팔세갈래근 긴갈래':[204,1052,40,151,1262,36,-0.103,0.028,-0.054],
  '위팔세갈래근 안쪽갈래':[202,1053,55,182,1195,57,0,-0.098,-0.10],
  '큰원근':[111,1213,12,165,1268,74,-0.545,-0.03,-0.384],
  '부리위팔근':[183,1188,72,138,1312,99,0.059,0.062,0.045],
  '팔꿈치근':[218,975,57,223,1057,47,0,-0.246,-0.157],
  '위팔노근':[267,855,110,233,1101,63,0.027,0.301,0.149],
  '뒤침근':[220,982,71,238,1050,64,0.191,0.116,0.132],
  '위팔근':[208,1032,77,195,1140,79,0,0.115,0.05],
  '위팔두갈래근 긴갈래':[214,1040,94,175,1250,95,0.004,0.025,0.017],
  '네모엎침근':[244,810,109,244,887,109,0.326,0.361,0.353],
  '자쪽손목폄근(일부)':[225,830,109,227,1047,55,0.061,0.125,0.081],
  '자쪽손목굽힘근 자갈래':[217,843,109,193,1021,64,-0.006,-0.162,-0.109],
  '가시위근':[80,1324,19,175,1327,78,0.054,0.078,0.075],
  '작은원근':[116,1239,21,183,1307,73,-0.081,0.046,-0.068],
  '원엎침근 위팔갈래':[253,946,90,196,1050,85,0.012,0.593,0.281],
};

function section([x,y,z,u,v,w]:Profile,side:number) {
  const start = new Vector3(x*side,y,z).multiplyScalar(.001);
  const line = new Vector3((u-x)*side,v-y,w-z).multiplyScalar(.001);
  return (p:Vector3)=>{
    const delta = p.clone().sub(start);
    const t = MathUtils.clamp(delta.dot(line)/line.lengthSq(),0,1);
    return delta.addScaledVector(line,-t).multiplyScalar(4*t*(1-t));
  };
}

function bind(mesh:Mesh,palette:Palette) {
  const {area,label,side:direction} = mesh.userData;
  const side = direction==='left' ? 1 : -1;
  function blend(path:Path,t:number) {
    function get(index:number) {
      const key = path+index;
      let slot = palette.get(key);
      if (!slot) palette.set(key,slot=arc(path,side,index/32));
      return slot.matrix;
    }
    const lo = Math.floor(t*32);
    return {start:get(lo),end:get(Math.min(32,lo+1)),mix:t*32-lo};
  }
  const profile = profiles[label];
  const apply = bindSurface(mesh,{
    rigid:false,
    sample:point=>route(label,area,point,blend),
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
  const correction = mid-(extended+bent)/2;
  return (depth:number)=>apply(MathUtils.lerp(extended,bent,depth)+4*correction*depth*(1-depth));
}

export function bindBenchMuscles(meshes:Mesh[]) {
  const left:Palette = new Map(), right:Palette = new Map();
  const updates:((depth:number)=>void)[] = [];
  for (const mesh of meshes) {
    const {area,label,side,layer} = mesh.userData;
    if (layer!=='muscle' && layer!=='band') continue;
    if (area==='chest' ? !label.startsWith('큰가슴근')
      : !['shoulder','upper-arm','elbow','forearm','wrist-hand'].includes(area) || label==='어깨올림근') continue;
    updates.push(bind(mesh,side==='left' ? left : right));
  }
  return (pose:ReturnType<typeof benchArms>,depth:number)=>{
    for (const slot of left.values()) slot.update(pose.left,depth);
    for (const slot of right.values()) slot.update(pose.right,depth);
    for (const update of updates) update(depth);
  };
}
