import { MathUtils, Euler, Matrix4, Vector3, type Mesh } from 'three';

// Left hand in the atlas, metres. Mirror x for the right hand.
const rad = Math.PI/180;
export const center = new Vector3(.261,.733,.168);
export const axis = new Vector3(1,Math.tan(13*rad),0).normalize();

// Display pivots fitted to opposing bone surfaces in the two atlas files.
// Each row holds millimetres, flexion in degrees and optional thumb opposition.
type Joint = [number,number,number,number,number?,number?];
function chain(spread:number,joints:Joint[]) {
  const rotation = new Matrix4().makeRotationZ(spread*rad);
  let parent = new Matrix4();
  return joints.map(([x,y,z,curl,turn,roll=0])=>{
    const pivot = new Vector3(x,y,z).multiplyScalar(.001);
    // The thumb turns in its own local frame. The other fingers wrap around
    // axes parallel to the shaft after their initial spread correction.
    if (turn!==undefined) {
      rotation.multiply(new Matrix4().makeRotationFromEuler(new Euler(curl*rad,turn*rad,roll*rad)));
    } else rotation.premultiply(new Matrix4().makeRotationAxis(axis,curl*rad));
    const joint = pivot.clone().applyMatrix4(parent);
    parent = rotation.clone().setPosition(joint.sub(pivot.applyMatrix4(rotation)));
    return {matrix:parent,y:y*.001};
  });
}

const fingers = [
  chain(-6,[[285,721.7,141.9,-58],[297.8,689.4,157.5,-51],[305.2,674.5,172.5,-48]]),
  chain(4,[[265.9,724,142,-43],[271.9,687.3,164.2,-83],[275.6,665.3,181.2,-37]]),
  chain(10,[[247.5,727.7,140.6,-26],[248.6,693.1,162.3,-78],[249.2,672.4,180.4,-36]]),
  chain(20,[[233.2,733.7,142.4,-3],[226,706,159.6,-64],[223.5,689,171.5,-41]]),
];
const thumb = chain(0,[[285.7,803.4,131.9,-19,13,3],[301.2,763.2,150.2,-29,-25,-45],[315.2,737.7,157,65,14,-8]]);
const bones = new Map<string,Matrix4>();
['검지','중지','약지','새끼손가락'].forEach((finger,d)=>{
  ['첫마디뼈','중간마디뼈','끝마디뼈'].forEach((part,i)=>bones.set(finger+' '+part,fingers[d][i].matrix));
});
['첫째 손허리뼈','엄지 첫마디뼈','엄지 끝마디뼈'].forEach((label,i)=>bones.set(label,thumb[i].matrix));
const thumbMuscles = new Set(['긴엄지굽힘근','짧은엄지벌림근','엄지맞섬근']);
const otherMuscles = new Set(['깊은손가락굽힘근','손가락폄근','새끼벌림근']);
const mirror = new Matrix4().makeScale(-1,1,1);

// Bake the fixed grip once into the scene's fresh geometries, before the
// standing rig samples rest positions. Leave the wrist and arm pivots intact.
export function bindBarGrip(meshes:Mesh[]) {
  const rest = new Vector3(), point = new Vector3(), target = new Vector3();
  for (const {geometry,userData:{area,label,side}} of meshes) {
    if (area!=='wrist-hand' && area!=='forearm') continue;
    const bone = bones.get(label);
    if (bone) {
      geometry.applyMatrix4(side==='right' ? mirror.clone().multiply(bone).multiply(mirror) : bone);
      continue;
    }
    const isThumb = thumbMuscles.has(label);
    if (!isThumb && !otherMuscles.has(label)) continue;
    const widths = isThumb ? [.015,.011,.008] : [.009,.007,.006];
    const sign = side==='right' ? -1 : 1;
    const position = geometry.getAttribute('position');
    for (let i=0;i<position.count;i++) {
      rest.fromBufferAttribute(position,i);
      rest.x *= sign;
      if (rest.y>.83) continue;
      // Keep the flexor on the palm side as the knuckles close.
      if (label==='깊은손가락굽힘근') rest.z += .0012*(1-MathUtils.smoothstep(rest.y,.713,.75));
      point.copy(rest);
      // The long finger tendons share one mesh, but are already separate
      // strands here, distal to the wrist. Blend across each knuckle.
      const digit = isThumb ? thumb : fingers[rest.x>.28 ? 0 : rest.x>.257 ? 1 : rest.x>.238 ? 2 : 3];
      for (let j=0;j<digit.length;j++) {
        const {matrix,y} = digit[j];
        const width = widths[j];
        const weight = isThumb && j===0 ? MathUtils.smoothstep(rest.x-rest.y,-.558,-.510)
          : MathUtils.smoothstep(y-rest.y,-width,width);
        if (weight) point.lerp(target.copy(rest).applyMatrix4(matrix),weight);
      }
      position.setXYZ(i,sign*point.x,point.y,point.z);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
}
