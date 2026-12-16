import { atlasMeshes, checkAttachments, monitorLegs } from './fullBody/rigChecks';
import { expect, it } from 'vitest';
import { Matrix4, Raycaster, Triangle, Vector3 } from 'three';
import { bindSquat, dragDepth, squatDepth, squatPose, squatTravel } from './squatRig';

it('하강과 상승이 같은 궤적을 따라가고 양발에서 이어지는 뼈 길이가 유지된다', () => {
  const standing = squatPose(0);
  expect(squatDepth(0)).toBe(0);
  expect(squatDepth(.5)).toBe(1);
  expect(squatDepth(1)).toBe(0);
  expect(squatPose(1).pelvis.y).toBeLessThan(standing.pelvis.y - .28);
  for (let i=0; i<=120; i++) {
    const depth = squatDepth(i/120);
    expect(depth).toBeCloseTo(squatDepth(1-i/120),10);
    const pose = squatPose(depth);
    expect(pose.foot).toEqual(standing.foot);
    for (const [a,b] of [['foot','leg'],['leg','pelvis'],['pelvis','upper'],['upper','lower']] as const) {
      expect(pose[a].distanceTo(pose[b])).toBeCloseTo(standing[a].distanceTo(standing[b]),10);
    }
  }
});

it('골반을 끈 거리만큼 내려가고 시작과 최저점에서 멈춘다',()=>{
  const start = squatPose(.3).pelvis.y;
  const end = squatPose(dragDepth(.3,.4)).pelvis.y;
  expect(start-end).toBeCloseTo(.4*squatTravel,4);
  expect(dragDepth(.4,-1)).toBe(0);
  expect(dragDepth(.9,1)).toBe(1);
});

it('전신 376개 표면에서 발바닥 고정, 좌우 연결, 근육 변형과 원위치 복귀를 검증한다', async () => {
  const meshes = await atlasMeshes();
  const apply = bindSquat(meshes);
  const muscle = meshes.find(m=>m.name==='FJ1418')!.geometry.getAttribute('position');
  const feet = meshes.filter(m=>m.userData.area==='ankle-foot' && m.userData.layer!=='band');
  expect(feet.length).toBe(58);
  apply(0);
  const checkLegs = monitorLegs(meshes);
  const soles = feet.map(m=>m.matrix.clone());
  const rest = muscle.array.slice();
  for (const t of [.25,.5,.75,1,.5,0]) {
    const pose = apply(t);
    checkLegs(t);
    expect(feet.every((m,i)=>m.matrix.equals(soles[i]))).toBe(true);
    for (const side of [-1,1]) {
      const matrix = (label:string) => meshes.find(m=>m.userData.label===label && m.userData.side===(side<0?'right':'left'))!.matrix;
      checkAttachments(meshes,side,t);
      if (t===1) {
        const center = (label:string) => {
          const m = meshes.find(m=>m.userData.label===label && m.userData.side===(side<0?'right':'left'))!;
          return m.geometry.boundingSphere!.center.clone().applyMatrix4(m.matrix);
        };
        const wrist = center('알머리뼈');
        expect(Math.abs(wrist.y-pose.upper.y)).toBeLessThan(.02);
        expect(wrist.z-pose.upper.z).toBeGreaterThan(.42);
        const palm = center('검지 첫마디뼈').sub(center('새끼손가락 첫마디뼈'))
          .cross(center('중지 첫마디뼈').sub(wrist)).normalize();
        expect(palm.x).toBeGreaterThan(.85);
      }
      const match = (a:Matrix4,b:Matrix4, xyz:Vector3) =>
        expect(xyz.clone().applyMatrix4(a).distanceTo(xyz.applyMatrix4(b))).toBeLessThan(1e-6);
      match(matrix('넙다리뼈'),matrix('정강뼈'),new Vector3(.072*side,.3945,.0745));
      match(matrix('넙다리뼈'),matrix('볼기뼈'),new Vector3(.0872*side,.8115,.079));
      match(matrix('정강뼈'),matrix('목말뼈(거골)'),new Vector3(.070*side,-.013,.079));
      match(matrix('위팔뼈'),matrix('어깨뼈'),new Vector3(.163*side,1.316,.076));
      expect(new Vector3(.0872*side,.8115,.079).applyMatrix4(matrix('볼기뼈')).y).toBeCloseTo(pose.pelvis.y);
    }
    for (const m of meshes) {
      expect(m.matrix.determinant()).toBeCloseTo(1,6);
      if (m.userData.layer==='bone') expect(m.matrix.equals(new Matrix4())).toBe(false);
    }
    if (t===1) {
      expect(muscle.array[1]).toBeLessThan(rest[1]-.1);
      const glute = meshes.find(m=>m.name==='FJ1418')!;
      const box = glute.geometry.boundingBox!;
      for (let i=0; i<muscle.count; i++) {
        expect(box.containsPoint(new Vector3().fromBufferAttribute(muscle,i))).toBe(true);
      }
      const face = new Triangle(...[0,1,2].map(i=>new Vector3().fromBufferAttribute(muscle,glute.geometry.index?.getX(i) ?? i)));
      const normal = face.getNormal(new Vector3());
      const origin = face.getMidpoint(new Vector3()).addScaledVector(normal,.5);
      const ray = new Raycaster(origin,normal.negate());
      expect(ray.intersectObject(glute).length).toBeGreaterThan(0);
    }
  }
  expect(muscle.array).toEqual(rest);
});
