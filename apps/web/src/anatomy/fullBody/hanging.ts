import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { Radii } from './armProfiles';
import { bindBarGrip } from './barGrip';
import { bindLats } from './latissimus';
import { pullArms, type PullArm } from './pullArms';
import { bindPullMuscles } from './pullMuscles';

function rail() {
  const bar = new Group();
  const steel = new MeshStandardMaterial({color:0x426165,roughness:.38,metalness:.4});
  const rubber = new MeshStandardMaterial({color:0x213c40,roughness:.85});
  const trim = new MeshStandardMaterial({color:0x78b6a6});
  const parts:Mesh[] = [];
  function cylinder(length:number,r:number,x:number,material:MeshStandardMaterial) {
    const part = new Mesh(new CylinderGeometry(r,r,length,32),material);
    part.rotation.z = Math.PI/2;
    part.position.x = x;
    bar.add(part);
    parts.push(part);
  }
  cylinder(1200,13.5,0,steel);
  for (const side of [1,-1]) {
    cylinder(224,14,side*340,rubber);
    cylinder(8,15,side*462,trim);
    cylinder(28,21,side*600,rubber);
  }
  return {bar,dispose(){
    parts.forEach(part=>part.geometry.dispose());
    for (const mat of [steel,rubber,trim]) mat.dispose();
  }};
}

function segment({userData:{label,area}}:Mesh):keyof PullArm|undefined {
  if (label==='어깨뼈') return 'scapula';
  if (label==='빗장뼈') return 'clavicle';
  if (label==='위팔뼈') return 'upper';
  if (label==='자뼈') return 'ulna';
  if (label==='노뼈') return 'radius';
  if (area==='wrist-hand') return 'hand';
}

export function hang(meshes:Mesh[],straight=false) {
  bindBarGrip(meshes);
  const muscles = bindPullMuscles(meshes,straight), lats = bindLats(meshes);
  const bones = meshes.flatMap(mesh=>{
    const joint = mesh.userData.layer==='bone' && segment(mesh);
    if (!joint) return [];
    mesh.matrixAutoUpdate = false;
    return [{joint,mesh}];
  });
  const {bar,dispose} = rail();
  let pose = pullArms(0,straight);
  bar.position.copy(pose.bar).multiplyScalar(1000);
  const placement = {origin:new Vector3(),rotation:new Quaternion()};
  const arm = (mesh:Mesh)=>mesh.userData.side==='left'?pose.left:pose.right;
  return {
    placement,decoration:bar,dispose,hideEquipmentOnFollow:true,
    suspend(next:typeof pose,progress:number,armStraight=straight,radii?:Radii) {
      pose = next;
      // Solve in atlas metres, then translate the body so that both
      // hands stay on the stationary shaft in stage millimetres.
      placement.origin.copy(bar.position).addScaledVector(pose.bar,-1000);
      for (const {joint,mesh} of bones) {
        mesh.matrix.copy(arm(mesh)[joint]);
        mesh.matrixWorldNeedsUpdate = true;
      }
      muscles(pose,progress,armStraight,radii);
      lats(pose);
    },
    orientation(mesh:Mesh) {
      if (mesh.userData.area==='upper-arm' && mesh.userData.layer==='muscle')
        return new Quaternion().setFromRotationMatrix(arm(mesh).upper);
    },
    followDirection(mesh:Mesh) {
      const {side,area,label} = mesh.userData;
      const sign = side==='right' ? -1 : 1;
      if (label==='어깨뼈') return new Vector3(.4*sign,0,-1);
      if (area==='upper-arm' || area==='elbow') return new Vector3(.65*sign,0,1);
    },
  };
}

export const latInfo = '넓은등근(광배근)과 큰원근(대원근)은 근사 모형입니다. 넓은등근의 밝은 끝부분은 위팔뼈에 닿는 힘줄을 나타냅니다.';
