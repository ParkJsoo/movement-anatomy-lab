import { Box3, Matrix4, type Mesh, Ray, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { axis, center } from './barGrip';
import { benchArms } from './benchArms';
import { atlasMeshes } from './rigChecks';
import { atSide, shoulder } from './standingRig';

it('봉이 어깨 위에서 가슴으로 내려가는 동안 양손의 간격과 관절축이 유지된다',()=>{
  const top = benchArms(0);
  expect(top.bar.y).toBeCloseTo(shoulder.y,1);
  expect(top.bar.z).toBeGreaterThan(.6);
  let previous = top;
  for (let i=1;i<=1000;i++) {
    const next = benchArms(i/1000);
    expect(next.bar.z).toBeLessThan(previous.bar.z);
    expect(next.bar.y).toBeLessThan(previous.bar.y);
    expect(next.bar.distanceTo(previous.bar)).toBeLessThan(.001);
    previous = next;
  }
  expect(previous.bar.y).toBeCloseTo(1.185,3);
  expect(previous.bar.z).toBeCloseTo(.24,2);
  for (const depth of [0,.25,.5,.75,1,.4,0]) {
    const {left,right,bar} = benchArms(depth);
    for (const sign of [-1,1]) {
      const {upper,ulna,radius,hand} = sign===1 ? left : right;
      const match = (a:Matrix4,b:Matrix4,p:Vector3)=>{
        expect(atSide(p,sign).applyMatrix4(a).distanceTo(atSide(p,sign).applyMatrix4(b))).toBeLessThan(1e-9);
      };
      match(new Matrix4(),upper,shoulder);
      match(upper,ulna,new Vector3(.211,1.040,.076));
      match(ulna,radius,new Vector3(.231,1.032,.072));
      match(ulna,radius,new Vector3(.240,.813,.117));
      match(radius,hand,new Vector3(.251,.807,.113));
      const grip = atSide(center,sign).applyMatrix4(hand);
      expect(grip.distanceTo(bar.clone().setX(.38*sign))).toBeLessThan(1e-9);
      expect(atSide(axis,sign).transformDirection(hand).x).toBeCloseTo(-sign,9);
      for (const bone of [upper,ulna,radius,hand]) expect(bone.determinant()).toBeCloseTo(1,9);
    }
  }
});

// A shared anatomical pivot alone cannot rule out a bone cutting through
// its neighbour. Cast each edge in the other mesh's local coordinates.
function crosses(source:Mesh,target:Mesh) {
  const relative = target.matrix.clone().invert().multiply(source.matrix);
  const vertices = source.geometry.getAttribute('position');
  const points = Array.from({length:vertices.count},(_,i)=>new Vector3().fromBufferAttribute(vertices,i).applyMatrix4(relative));
  const indices = source.geometry.index!.array;
  const positions = target.geometry.getAttribute('position'), faces = target.geometry.index!.array;
  const other = Array.from({length:positions.count},(_,i)=>new Vector3().fromBufferAttribute(positions,i));
  const box = new Box3(), ray = new Ray(), hit = new Vector3();
  for (let i=0;i<indices.length;i+=3) for (let j=0;j<3;j++) {
    const from = indices[i+j], to = indices[i+(j+1)%3];
    if (from>=to) continue;
    const a = points[from], b = points[to];
    if (!box.set(a,a).expandByPoint(b).intersectsBox(target.geometry.boundingBox!)) continue;
    ray.origin.copy(a);
    ray.direction.subVectors(b,a).normalize();
    for (let k=0;k<faces.length;k+=3) {
      if (ray.intersectTriangle(other[faces[k]],other[faces[k+1]],other[faces[k+2]],false,hit) &&
        hit.distanceToSquared(a)<=b.distanceToSquared(a)) return true;
    }
  }
  return false;
}

it('실제 양팔의 팔꿈치와 손목에서 뼈가 서로 관통하지 않는다',async()=>{
  const meshes = await atlasMeshes();
  for (const side of ['left','right'] as const) {
    const bone = (label:string)=>meshes.find(m=>m.userData.side===side && m.userData.label===label)!;
    const arm = bone('위팔뼈'), ulna = bone('자뼈'), radius = bone('노뼈');
    const lunate = bone('반달뼈'), scaphoid = bone('손배뼈');
    for (const depth of [0,.25,.5,.75,1]) {
      const pose = benchArms(depth)[side];
      arm.matrix.copy(pose.upper);
      ulna.matrix.copy(pose.ulna);
      radius.matrix.copy(pose.radius);
      lunate.matrix.copy(pose.hand);
      scaphoid.matrix.copy(pose.hand);
      for (const [a,b] of [[arm,ulna],[arm,radius],[ulna,radius],[ulna,lunate],[radius,scaphoid]]) {
        expect(crosses(a,b)||crosses(b,a),side+' '+a.userData.label+'–'+b.userData.label+' '+depth).toBe(false);
      }
    }
  }
},15000);
