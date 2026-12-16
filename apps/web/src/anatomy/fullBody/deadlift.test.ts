import { Group, Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { axis, center } from './barGrip';
import { cycle } from './cycle';
import deadlift from './deadlift';
import { deadliftPose } from './deadliftRig';
import { atlasMeshes, checkAttachments, measureShape, monitorLegs } from './rigChecks';
import { atSide, elbow, shoulder } from './standingRig';

it('바벨은 수직으로 올라가며 무릎을 지난 뒤 골반이 앞으로 온다',()=>{
  const start = deadliftPose(0);
  const passing = deadliftPose(.4);
  expect(start.grip.y).toBeCloseTo(.15,2);
  expect(start.pelvis.y).toBeGreaterThan(start.leg.y);
  expect(start.upper.y).toBeGreaterThan(start.pelvis.y);
  expect(passing.grip.y).toBeCloseTo(passing.leg.y,1);
  expect(passing.shin).toBeLessThan(start.shin*.2);
  expect(passing.trunk).toBeGreaterThan(start.trunk*.7);
  expect(deadliftPose(1).pelvis.z-passing.pelvis.z).toBeGreaterThan(.25);
  let previous = start;
  for (let i=1;i<=240;i++) {
    const pose = deadliftPose(i/240);
    expect(pose.grip.y).toBeGreaterThan(previous.grip.y);
    expect(pose.grip.z).toBeCloseTo(start.grip.z,10);
    for (const [a,b] of [['foot','leg'],['leg','pelvis'],['pelvis','upper'],['upper','lower'],['lower','grip']] as const) {
      expect(pose[a].distanceTo(pose[b])).toBeCloseTo(start[a].distanceTo(start[b]),10);
    }
    previous = pose;
  }
});

it('상승과 하강 중에 끌어도 봉이 같은 거리만큼 움직이고 현재 방향을 보존한다',()=>{
  const {drag,step,travel} = deadlift.control;
  const height = (phase:number)=>deadliftPose(cycle(phase)).grip.y;
  for (const phase of [.23,.77]) {
    const next = drag(phase,-.25);
    expect(height(next)-height(phase)).toBeCloseTo(.25*travel,4);
    expect(next>.5).toBe(phase>.5);
    expect(drag(next,.25)).toBeCloseTo(phase,4);
    expect(drag(phase,3)).toBe(phase>.5 ? 1 : 0);
    expect(drag(phase,-3)).toBe(.5);
  }
  expect(step(0,-1)).toBeGreaterThan(0);
  expect(step(0,1)).toBe(0);
  expect(step(.5,1)).toBeLessThan(.5);
  expect(step(.5,-1)).toBe(.5);
});

function shaftGap(legs:Mesh[],grip:Vector3) {
  const v = new Vector3();
  let min = Infinity;
  for (const mesh of legs) {
    const points = mesh.geometry.getAttribute('position');
    for (let i=0;i<points.count;i++) {
      v.fromBufferAttribute(points,i).applyMatrix4(mesh.matrix);
      min = Math.min(min,(v.y-grip.y)**2+(v.z-grip.z)**2);
    }
  }
  return Math.sqrt(min)-.014;
}

it('전신 표면에서 양손과 봉, 발과 바닥, 어깨·골반 연결과 좌우 근육 변형을 유지한다',async()=>{
  const meshes = await atlasMeshes();
  const rig = deadlift.bind(meshes);
  const feet = meshes.filter(m=>m.userData.area==='ankle-foot' && m.userData.layer!=='band');
  const legs = meshes.filter(m=>['hip','thigh','knee','calf','ankle-foot'].includes(m.userData.area));
  rig.apply(.5);
  const soles = feet.map(m=>m.matrix.clone());
  const checkLegs = monitorLegs(meshes);
  const shoulders = meshes.filter(m=>/^(큰가슴근|어깨세모근)/.test(m.userData.label)).map(m=>{
    const measure = measureShape(m);
    return {measure,volume:measure().volume,label:m.userData.label};
  });
  expect(shoulders).toHaveLength(12);
  const bar = rig.decoration.children.find(m=>m instanceof Group)!;
  for (const phase of [.4,.3,.25,.22,.2,.17,.15,.1,0,.75,1,.5]) {
    rig.apply(phase);
    const grip = rig.anchor();
    expect(bar.position.distanceTo(grip.clone().multiplyScalar(1000))).toBeLessThan(1e-6);
    expect(shaftGap(legs,grip)).toBeGreaterThan(.003);
    expect(feet.every((m,i)=>m.matrix.equals(soles[i]))).toBe(true);
    const bend = 1-cycle(phase);
    checkLegs(bend);
    for (const {measure,volume,label} of shoulders) {
      expect(Math.abs(measure().volume/volume-1),label).toBeLessThan(.1);
    }
    for (const side of [-1,1]) {
      checkAttachments(meshes,side,bend);
      const matrix = (label:string)=>meshes.find(m=>m.userData.label===label && m.userData.side===(side<0?'right':'left'))!.matrix;
      const hand = matrix('셋째 손허리뼈');
      const palm = atSide(center,side).applyMatrix4(hand);
      expect(palm.y).toBeCloseTo(grip.y,8);
      expect(palm.z).toBeCloseTo(grip.z,8);
      expect(side*palm.x).toBeGreaterThan(.21);
      expect(atSide(axis,side).transformDirection(hand).x).toBeCloseTo(-side,8);
      const arm = matrix('위팔뼈');
      // Rotating both forearm bones with the grip would drive the
      // proximal ulna through the humerus even if one pivot still matched.
      const ulna = matrix('자뼈');
      for (const [i,value] of arm.elements.entries()) expect(ulna.elements[i]).toBeCloseTo(value,9);
      for (const [joint,part] of [[shoulder,'어깨뼈'],[elbow,'자뼈'],
        [new Vector3(.231,1.032,.072),'노뼈'],[new Vector3(.240,.813,.117),'노뼈']] as const) {
        const p = atSide(joint,side);
        expect(p.clone().applyMatrix4(arm).distanceTo(p.applyMatrix4(matrix(part)))).toBeLessThan(1e-6);
      }
    }
  }
  rig.dispose();
},15000);
