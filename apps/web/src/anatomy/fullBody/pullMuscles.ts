import { MathUtils, type Mesh, type Vector3 } from 'three';
import { bindArmMuscles, type Path, type Profile } from './armMuscles';
import { bindTeres } from './teresMajor';
import type { pullArms } from './pullArms';

// Additional routes joining the moving shoulder girdle to the fixed thorax.
// Weight is measured in the undeformed atlas, in metres.
function sample(label:string,area:string,p:Vector3):[Path,number]|undefined {
  const {y,z}=p, x=Math.abs(p.x);
  const linear = (v:number,a:number,b:number)=>MathUtils.clamp((v-a)/(b-a),0,1);
  if (area==='upper-back') {
    if (label==='등세모근 위부분') return ['clavicle',linear(x+z*.4,.041,.112)];
    if (label==='등세모근 중간부분') return ['scapula',linear(x,.01,.122)];
    if (label==='등세모근 아래부분') return ['scapula',linear(x,.012,.115)];
    return ['scapula',linear(x,.012,.058)];
  }
  if (label==='목빗근') return ['clavicle',linear(x,.013,.028)*(1-linear(y,1.337,1.39))];
  if (label==='어깨올림근') return ['scapula',1-linear(y,1.347,1.424)];
  if (label==='작은가슴근') return ['scapula',1-linear(z,.098,.152)];
  if (label==='앞톱니근') return ['scapula',1-linear(z,.014,.055)];
  if (label==='위팔세갈래근 긴갈래' && y>1.16) return ['shoulder',1-linear(y,1.255,1.293)];
  if (label==='어깨세모근 빗장부분') return ['front',linear(x-y,-1.19,-1.08)];
  if (label==='부리위팔근') return ['coracoid',1-linear(y,1.21,1.315)];
  if (label==='위팔두갈래근 짧은갈래') return ['shortHead',1-linear(y,1.216,1.315)];
  if (label==='가시위근') return ['cuff',MathUtils.smoothstep(x,.13,.174)];
  if (label==='큰가슴근 빗장부분') return ['upperPec',MathUtils.smoothstep(x-.6*z,.019,.115)*(1-MathUtils.smoothstep(y,1.29,1.33))];
}

// Route the deltoid around the overhead humerus and the cuff over the
// scapular spine. The arc weight is zero at both attachments.
const offsets:Partial<Record<Path,[number,number,number]>> = {
  front:[-24,-24,-12], middle:[-18,-6,-32], cuff:[12,12,-12],
  upperPec:[18,8,27], pec:[0,-18,9],
};

function clearance(path:Path,side:number,w:number,progress:number,point:Vector3) {
  const lift = w*(1-progress)**2;
  const delta = offsets[path];
  if (delta) {
    point.x += side*delta[0]*lift*.001;
    point.y += delta[1]*lift*.001;
    point.z += delta[2]*lift*.001;
  }
}

// Atlas centre lines (mm) and relative radius adjustments at hang, top and
// mid pull. Fit the supplied mesh volume; the values do not model activation.
const profiles:Record<string,Profile> = {
  '등세모근 아래부분':[8,1165,-7,122,1333,16,-0.11,0,-0.042],
  '등세모근 중간부분':[5,1345,7,145,1347,48,0.017,0,0.01],
  '등세모근 위부분':[15,1440,36,100,1350,63,0.123,0,0.036],
  '큰마름근':[12,1277,7,58,1277,4,-0.23,0,-0.101],
  '작은마름근':[12,1330,21,55,1330,12,-0.023,0,-0.01],
  '어깨올림근':[34,1440,75,68,1336,22,-0.016,0,-0.018],
  '작은가슴근':[100,1222,159,120,1316,91,0.064,0,-0.015],
  '앞톱니근':[92,1240,13,92,1240,55,0.197,0,0.005],
  '어깨밑근':[82,1252,13,152,1314,85,0.023,0.004,0],
  '가시아래근':[92,1252,2,177,1303,56,0.048,0.023,0.035],
  '목빗근':[30,1328,136,50,1478,65,0.054,0,0.016],
  '짧은노쪽손목폄근':[249,808,105,241,1055,64,0.042,-0.027,-0.008],
  '긴노쪽손목폄근':[260,815,107,235,1070,62,0.048,-0.019,-0.009],
  '노쪽손목굽힘근':[257,805,122,193,1044,80,-0.025,0.056,0.029],
  '손가락폄근':[251,810,108,243,1045,50,0.046,-0.044,-0.014],
  '위팔두갈래근 짧은갈래':[200,1080,91,143,1316,102,0.004,0,0.006],
  '큰가슴근 빗장부분':[90,1326,120,181,1257,90,0.319,-0.125,0.124],
  '큰가슴근 복장갈비부분':[65,1240,184,177,1260,89,0.049,-0.068,0.007],
  '큰가슴근 배부분':[78,1120,202,170,1262,88,0.146,-0.187,0.044],
  '어깨세모근 빗장부분':[148,1341,102,186,1226,82,0.371,-0.052,0.245],
  '어깨세모근 봉우리부분':[166,1340,64,212,1221,72,0.36,0.196,0.222],
  '어깨세모근 가시부분':[157,1326,31,206,1228,55,-0.136,0.101,-0.122],
  '위팔세갈래근 가쪽갈래':[213,1053,46,199,1248,45,0,-0.052,-0.034],
  '위팔세갈래근 긴갈래':[204,1052,40,151,1262,36,-0.089,-0.069,-0.105],
  '위팔세갈래근 안쪽갈래':[202,1053,55,182,1195,57,0,-0.063,-0.089],
  '부리위팔근':[183,1188,72,138,1312,99,.11,-.045,.10],
  '팔꿈치근':[218,975,57,223,1057,47,0,-0.292,-0.192],
  '위팔노근':[267,855,110,233,1101,63,0.028,0.34,0.169],
  '뒤침근':[220,982,71,238,1050,64,0.204,0.128,0.174],
  '위팔근':[208,1032,77,195,1140,79,0,0.128,0.057],
  '위팔두갈래근 긴갈래':[214,1040,94,175,1250,95,0.004,0.027,0.016],
  '네모엎침근':[244,810,109,244,887,109,0.337,0.387,0.414],
  '자쪽손목폄근(일부)':[225,830,109,227,1047,55,0.063,0.156,0.11],
  '자쪽손목굽힘근 자갈래':[217,843,109,193,1021,64,-0.006,-0.182,-0.128],
  '가시위근':[80,1324,19,175,1327,78,0.074,0.098,0.09],
  '작은원근':[116,1239,21,183,1307,73,0.055,0.011,-0.019],
  '원엎침근 위팔갈래':[253,946,90,196,1050,85,0.013,0.835,0.363],
};

// Keep the straight arm in its hang pose. Only muscles crossing
// the shoulder girdle change section during scapular depression.
const straightTop:Record<string,number> = {
  '목빗근':0.01, '어깨세모근 빗장부분':0.613, '어깨세모근 봉우리부분':0.445,
  '어깨세모근 가시부분':-0.172, '가시아래근':0.042, '작은원근':0.07,
  '위팔세갈래근 긴갈래':-0.093, '큰가슴근 빗장부분':0.445, '큰가슴근 복장갈비부분':0.028,
  '큰가슴근 배부분':0.112, '등세모근 아래부분':-0.042, '등세모근 중간부분':0.004,
  '등세모근 위부분':0.022, '부리위팔근':.13,
  '작은가슴근':-0.005, '앞톱니근':0.014, '큰마름근':-0.101,
  '어깨올림근':-0.035, '작은마름근':-0.039,
};

export function bindPullMuscles(meshes:Mesh[],straight=false) {
  const teres = bindTeres(meshes);
  const update = bindArmMuscles(meshes.filter(mesh=>{
    const {area,label} = mesh.userData;
    if (label==='넓은등근' || label==='큰원근') return false;
    return label==='목빗근' || ['upper-back','chest','shoulder','upper-arm','elbow','forearm','wrist-hand'].includes(area);
  }),{profiles,sample,clearance,straightTop});
  return (pose:ReturnType<typeof pullArms>,progress:number,armStraight=straight)=>{
    update(pose,progress,armStraight);
    teres(pose);
  };
}
