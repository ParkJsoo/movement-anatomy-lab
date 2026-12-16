import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { axis, center } from './barGrip';
import { pullArms } from './pullArms';
import { atlasMeshes, checkArmClearance } from './rigChecks';
import { atSide, shoulder } from './standingRig';

it.each([false,true])('어깨부터 양손까지 이어지고 매달린 자세에서 일정한 방향으로 당긴다 (팔 펴기 %s)',straight=>{
  const start = pullArms(0);
  expect(pullArms(0,straight)).toEqual(start);
  let previous = start.bar;
  for (let i=1;i<=1000;i++) {
    const {bar} = pullArms(i/1000,straight);
    expect(bar.y).toBeLessThan(previous.y);
    expect(bar.distanceTo(previous)).toBeLessThan(.001);
    previous = bar;
  }
  expect(start.bar.y-previous.y).toBeGreaterThan(straight ? .025 : .50);
  for (const t of [0,.25,.5,.75,1,.4,0]) {
    const {left,right,bar} = pullArms(t,straight);
    for (const sign of [-1,1]) {
      const {upper,ulna,radius,hand,scapula,clavicle} = sign===1 ? left : right;
      const match = (a:Matrix4,b:Matrix4,p:Vector3)=>{
        expect(atSide(p,sign).applyMatrix4(a).distanceTo(atSide(p,sign).applyMatrix4(b))).toBeLessThan(1e-9);
      };
      match(new Matrix4(),clavicle,new Vector3(.014,1.320,.136));
      match(clavicle,scapula,new Vector3(.143,1.348,.067));
      match(scapula,upper,shoulder);
      match(upper,ulna,new Vector3(.211,1.0395,.0765));
      match(ulna,radius,new Vector3(.231,1.032,.072));
      match(ulna,radius,new Vector3(.240,.813,.117));
      match(radius,hand,new Vector3(.249,.807,.111));
      if (straight) expect(upper.elements).toEqual(ulna.elements);
      const grip = atSide(center,sign).applyMatrix4(hand);
      expect(grip.distanceTo(bar.clone().setX(.345*sign))).toBeLessThan(1e-9);
      expect(atSide(axis,sign).transformDirection(hand).x).toBeCloseTo(-sign,9);
      for (const bone of [upper,ulna,radius,hand,scapula,clavicle]) expect(bone.determinant()).toBeCloseTo(1,9);
    }
  }
});

it('철봉이 얼굴 앞을 지나 턱보다 낮아지고 양쪽 팔꿈치·손목뼈가 서로 관통하지 않는다',async()=>{
  const meshes = await atlasMeshes();
  const chin = meshes.find(m=>m.userData.label==='아래턱뼈')!.geometry.boundingBox!;
  expect(pullArms(1).bar.y+.014).toBeLessThan(chin.min.y);
  const head = meshes.filter(m=>m.userData.area==='head').map(m=>m.geometry.boundingBox!);
  // Each GLB bounding box encloses the entire surface. Closest distance
  // to the infinite X-axis shaft gives a lower bound on face clearance.
  let clearance = Infinity;
  for (let i=0;i<=200;i++) {
    const {bar} = pullArms(i/200);
    for (const box of head) {
      const dy = Math.max(0,box.min.y-bar.y,bar.y-box.max.y);
      const dz = Math.max(0,box.min.z-bar.z,bar.z-box.max.z);
      clearance = Math.min(clearance,Math.hypot(dy,dz)-.014);
    }
  }
  expect(clearance).toBeGreaterThan(.01);
  checkArmClearance(meshes,pullArms);
},15000);
