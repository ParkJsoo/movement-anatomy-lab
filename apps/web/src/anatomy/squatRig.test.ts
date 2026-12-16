import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Matrix4, Mesh, Raycaster, Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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

// A closed mesh's signed volume and distances across its belly do not change
// under rigid motion. Use them together so translation alone cannot pass.
function measureShape(mesh:Mesh) {
  const positions = mesh.geometry.getAttribute('position');
  const faces = mesh.geometry.index!;
  const a=new Vector3(), b=new Vector3(), c=new Vector3();
  const bounds = mesh.geometry.boundingBox!;
  const mid = (bounds.min.y+bounds.max.y)/2;
  const belt = (bounds.max.y-bounds.min.y)*.1;
  const ids = Array.from({length:positions.count},(_,i)=>i).filter(i=>Math.abs(positions.getY(i)-mid)<belt);
  const pick = (n:number) => ids[Math.floor(n*ids.length/32)];
  return () => {
    let volume = 0;
    for (let i=0;i<faces.count;i+=3) {
      a.fromBufferAttribute(positions,faces.getX(i));
      b.fromBufferAttribute(positions,faces.getX(i+1));
      c.fromBufferAttribute(positions,faces.getX(i+2));
      volume += a.dot(b.cross(c));
    }
    const widths:number[]=[];
    for (let i=0;i<32;i++) for (let j=0;j<i;j++) {
      widths.push(a.fromBufferAttribute(positions,pick(i)).distanceTo(b.fromBufferAttribute(positions,pick(j))));
    }
    return {volume:Math.abs(volume)/6,widths};
  };
}

it('전신 376개 표면에서 발바닥 고정, 좌우 연결, 근육 변형과 원위치 복귀를 검증한다', async () => {
  const meshes:Mesh[] = [];
  for (const name of ['body','body-extra']) {
    const data = new Uint8Array(readFileSync('public/anatomy/'+name+'.glb'));
    const {scene} = await new GLTFLoader().parseAsync(data.buffer,'');
    scene.traverse(item=>{ if (item instanceof Mesh) meshes.push(item); });
  }
  expect(meshes).toHaveLength(376);
  // Pairs of nearby vertices in the pinned GLBs, not measured attachment sites.
  const links = [
    ['큰볼기근','넙다리뼈',403,520,477,1061],
    ['큰볼기근','볼기뼈',783,1020,707,1021],
    ['넙다리두갈래근 긴갈래','볼기뼈',2225,17,2235,51],
    ['반막근','볼기뼈',1400,12,1046,4],
    ['반힘줄근','볼기뼈',810,27,528,19],
    ['어깨올림근','고리뼈',1602,11,1602,1022],
    ['위팔세갈래근 긴갈래','어깨뼈',797,10635,642,2687],
    ['어깨세모근 가시부분','어깨뼈',927,1761,608,760],
    ['작은원근','어깨뼈',99,12498,100,2793],
  ] as const;
  const apply = bindSquat(meshes);
  const muscle = meshes.find(m=>m.name==='FJ1418')!.geometry.getAttribute('position');
  const feet = meshes.filter(m=>m.userData.area==='ankle-foot' && m.userData.layer!=='band');
  expect(feet.length).toBe(58);
  apply(0);
  const labels = ['넙다리곧은근','가쪽넓은근','중간넓은근','안쪽넓은근','큰볼기근','반막근','반힘줄근','넙다리두갈래근 긴갈래'];
  const shapes = meshes.filter(m=>labels.includes(m.userData.label)).map(mesh=>{
    const measure = measureShape(mesh);
    return {measure,base:measure(),label:mesh.userData.label};
  });
  expect(shapes).toHaveLength(16);
  const soles = feet.map(m=>m.matrix.clone());
  const rest = muscle.array.slice();
  for (const t of [.25,.5,.75,1,.5,0]) {
    const pose = apply(t);
    for (const {measure,base,label} of shapes) {
      const {volume,widths} = measure();
      expect(Math.abs(volume/base.volume-1),label).toBeLessThan(.05);
      const change = Math.sqrt(widths.reduce((sum,v,i)=>sum+(v-base.widths[i])**2,0)/widths.length);
      if (t===1) expect(change,label).toBeGreaterThan(.00065);
      if (t===0) expect(change,label).toBe(0);
    }
    expect(feet.every((m,i)=>m.matrix.equals(soles[i]))).toBe(true);
    for (const side of [-1,1]) {
      const matrix = (label:string) => meshes.find(m=>m.userData.label===label && m.userData.side===(side<0?'right':'left'))!.matrix;
      const vertex = (label:string,i:number) => {
        const m = meshes.find(m=>m.userData.label===label && (!m.userData.side || m.userData.side===(side<0?'right':'left')))!;
        return new Vector3().fromBufferAttribute(m.geometry.getAttribute('position'),i).applyMatrix4(m.matrix);
      };
      for (const [a,b,r1,r2,l1,l2] of links) {
        const gap = vertex(a,side<0?r1:l1).distanceTo(vertex(b,side<0?r2:l2));
        expect(gap,a+'–'+b+' at '+t).toBeLessThan(.003);
      }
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
