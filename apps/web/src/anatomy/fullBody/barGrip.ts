import { digitPoints } from './landmarks';
import { MathUtils, Euler, Matrix4, Vector3, type Mesh } from 'three';

// Left hand in the atlas, metres. Mirror x for the right hand.
const rad = Math.PI/180;
export const center = new Vector3(.261,.733,.168);
export const axis = new Vector3(1,Math.tan(13*rad),0).normalize();

// Display pivots fitted to opposing bone surfaces in the two atlas files.
// Each row holds millimetres, flexion in degrees and optional thumb opposition.
type Joint = [number,number,number,number,number?,number?];
function chain(spread:number,joints:Joint[],amount:number) {
  const rotation = new Matrix4().makeRotationZ(spread*rad*amount);
  let parent = new Matrix4();
  return joints.map(([x,y,z,curl,turn,roll=0])=>{
    const pivot = new Vector3(x,y,z).multiplyScalar(.001);
    // The thumb turns in its own local frame. The other fingers wrap around
    // axes parallel to the shaft after their initial spread correction.
    if (turn!==undefined) {
      rotation.multiply(new Matrix4().makeRotationFromEuler(new Euler(curl*rad*amount,turn*rad*amount,roll*rad*amount)));
    } else rotation.premultiply(new Matrix4().makeRotationAxis(axis,curl*rad*amount));
    const joint = pivot.clone().applyMatrix4(parent);
    parent = rotation.clone().setPosition(joint.sub(pivot.applyMatrix4(rotation)));
    return {matrix:parent,y:y*.001};
  });
}

export function gripFingers(amount:number) {
  const closure=MathUtils.clamp(amount,0,1);
  return digitPoints.map((points,i)=>{
    if (i!==4) return chain([-6,4,10,20][i],points,closure);
    // Keep the opposed thumb on the far side of the shaft during opening.
    // Interpolating from atlas rest would send both phalanges through the bar.
    const thumb=chain(0,points,1);
    const [x,y,z]=points[0];
    const joint=new Vector3(x,y,z).multiplyScalar(.001);
    const open=new Matrix4().makeRotationAxis(axis,-35*rad*(1-closure));
    open.setPosition(joint.clone().sub(joint.applyMatrix4(open)));
    for (const segment of thumb) segment.matrix.premultiply(open);
    return thumb;
  });
}
const fingers=gripFingers(1);
const thumb = fingers[4];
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
