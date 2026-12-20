import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { axis, center } from './barGrip';
import { benchArms } from './benchArms';
import { atlasMeshes, checkArmClearance } from './rigChecks';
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
      const {upper,ulna,radius,hand,scapula,clavicle} = sign===1 ? left : right;
      const match = (a:Matrix4,b:Matrix4,p:Vector3)=>{
        expect(atSide(p,sign).applyMatrix4(a).distanceTo(atSide(p,sign).applyMatrix4(b))).toBeLessThan(1e-9);
      };
      match(scapula,upper,shoulder);
      match(clavicle,scapula,new Vector3(.143,1.348,.067));
      match(clavicle,sign===1 ? top.left.clavicle : top.right.clavicle,new Vector3(.014,1.32,.136));
      match(upper,ulna,new Vector3(.211,1.040,.076));
      match(ulna,radius,new Vector3(.231,1.032,.072));
      match(ulna,radius,new Vector3(.240,.813,.117));
      match(radius,hand,new Vector3(.251,.807,.113));
      const grip = atSide(center,sign).applyMatrix4(hand);
      expect(grip.distanceTo(bar.clone().setX(.38*sign))).toBeLessThan(1e-9);
      expect(atSide(axis,sign).transformDirection(hand).x).toBeCloseTo(-sign,9);
      for (const bone of [scapula,clavicle,upper,ulna,radius,hand]) expect(bone.determinant()).toBeCloseTo(1,9);
    }
  }
});

it('실제 양팔의 팔꿈치와 손목에서 뼈가 서로 관통하지 않는다',async()=>{
  const meshes = await atlasMeshes();
  checkArmClearance(meshes,benchArms);
},15000);
