import { armProfiles, type Radii } from './armProfiles';
import type { Mesh } from 'three';
import { bindArmMuscles, type Profile } from './armMuscles';

export const benchRadii:Radii = {
  FJ1447:[0.267,-0.137,-0.04], // 큰가슴근 빗장부분
  FJ1464:[0.052,-0.082,-0.031], // 큰가슴근 복장갈비부분
  FJ1446:[0.054,-0.243,-0.137], // 큰가슴근 배부분
  FJ1468:[0.559,-0.099,0.079], // 어깨세모근 빗장부분
  FJ1467:[0.388,0.235,0.345], // 어깨세모근 봉우리부분
  FJ1513:[-0.204,0.272,-0.082], // 어깨세모근 가시부분
  FJ1477:[0,-0.057,-0.039], // 위팔세갈래근 가쪽갈래
  FJ1479:[-0.103,0.028,-0.054], // 위팔세갈래근 긴갈래
  FJ1480:[0,-0.098,-0.10], // 위팔세갈래근 안쪽갈래
  FJ1488:[0.059,0.062,0.045], // 부리위팔근
  FJ1485:[0,-0.246,-0.157], // 팔꿈치근
  FJ1487:[0.027,0.301,0.149], // 위팔노근
  FJ1505:[0.191,0.116,0.132], // 뒤침근
  FJ1486:[0,0.115,0.05], // 위팔근
  FJ1478:[0.004,0.025,0.017], // 위팔두갈래근 긴갈래
  FJ1503:[0.326,0.361,0.353], // 네모엎침근
  FJ1472:[0.061,0.125,0.081], // 자쪽손목폄근(일부)
  FJ1518:[-0.006,-0.162,-0.109], // 자쪽손목굽힘근 자갈래
  FJ1506:[0.054,0.078,0.075], // 가시위근
  FJ1508:[-0.081,0.046,-0.068], // 작은원근
  FJ1474:[0.012,0.593,0.281], // 원엎침근 위팔갈래
};

const profiles:Record<string,Profile> = {
  ...armProfiles(benchRadii),
  '큰원근':[111,1213,12,165,1268,74,-0.545,-0.03,-0.384],
};

export function bindBenchMuscles(meshes:Mesh[],radii?:Radii) {
  return bindArmMuscles(meshes.filter(mesh=>{
    const {area,label} = mesh.userData;
    return area==='chest' ? label.startsWith('큰가슴근')
      : ['shoulder','upper-arm','elbow','forearm','wrist-hand'].includes(area) && label!=='어깨올림근';
  }),{profiles:radii ? {...profiles,...armProfiles(radii)} : profiles});
}
