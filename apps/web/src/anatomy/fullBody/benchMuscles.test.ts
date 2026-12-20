import { Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { bindBarGrip } from './barGrip';
import { benchArms } from './benchArms';
import { bindBenchMuscles } from './benchMuscles';
import { atlasMeshes, measureShape } from './rigChecks';

// Pairs of neighbouring atlas vertices, not measured attachment sites.
// Muscle and bone index for the left side, then for the right.
const links = [
  ['큰가슴근 빗장부분','빗장뼈',814,470,889,427],
  ['큰가슴근 빗장부분','위팔뼈',60,900,3,862],
  ['큰가슴근 복장갈비부분','복장뼈몸통',3127,1840,3051,363],
  ['큰가슴근 복장갈비부분','위팔뼈',0,900,162,1183],
  ['큰가슴근 배부분','위팔뼈',78,545,76,1278],
  ['어깨세모근 빗장부분','빗장뼈',750,526,793,161],
  ['어깨세모근 빗장부분','위팔뼈',166,1212,119,807],
  ['어깨세모근 봉우리부분','어깨뼈',535,1197,494,12308],
  ['어깨세모근 봉우리부분','위팔뼈',144,1458,125,659],
  ['어깨세모근 가시부분','어깨뼈',608,760,927,1761],
  ['어깨세모근 가시부분','위팔뼈',205,1468,210,859],
  ['위팔세갈래근 가쪽갈래','위팔뼈',987,1058,1235,1279],
  ['위팔세갈래근 가쪽갈래','자뼈',132,210,99,140],
  ['위팔세갈래근 안쪽갈래','위팔뼈',399,653,277,999],
  ['위팔세갈래근 안쪽갈래','자뼈',33,211,35,150],
  ['위팔세갈래근 긴갈래','어깨뼈',642,2687,797,10635],
  ['위팔세갈래근 긴갈래','자뼈',3,217,145,4],
  ['위팔두갈래근 긴갈래','노뼈',26,201,15,303],
] as const;

const vertex = (mesh:Mesh,i:number)=>new Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'),i);

it('벤치프레스에서 가슴·어깨·삼두근 양쪽의 부착과 부피를 유지하며 형상을 바꾼다',async()=>{
  const meshes = await atlasMeshes();
  bindBarGrip(meshes);
  const muscles = meshes.filter(m=>/^(큰가슴근|어깨세모근|위팔세갈래근)/.test(m.userData.label));
  expect(muscles).toHaveLength(18);
  const samples = muscles.map(m=>{
    const measure = measureShape(m);
    return {measure,label:m.userData.label,rest:measure(),start:[] as number[]};
  });
  const apply = bindBenchMuscles(meshes);
  for (const depth of [0,.125,.25,.375,.5,.625,.75,.875,1,.25,0]) {
    const pose = benchArms(depth);
    apply(pose,depth);
    for (const sample of samples) {
      const {volume,widths} = sample.measure();
      expect(Math.abs(volume/sample.rest.volume-1),sample.label).toBeLessThan(.05);
      if (!sample.start.length) sample.start=widths;
      else if (depth===0) expect(widths).toEqual(sample.start);
      if (depth===1) {
        const rms = Math.sqrt(widths.reduce((s,v,i)=>s+(v-sample.start[i])**2,0)/widths.length);
        expect(rms,sample.label).toBeGreaterThan(.00065);
      }
    }
    for (const side of ['left','right'] as const) {
      const find = (name:string)=>meshes.find(m=>m.userData.label===name && (!m.userData.side || m.userData.side===side))!;
      const {upper,ulna,radius,hand,scapula,clavicle} = pose[side];
      // A correct insertion alone cannot catch the belly bowing away
      // from the distal humerus as the elbow flexes. Check in its frame.
      const local = upper.clone().invert();
      const x = side==='left' ? .211 : -.211;
      for (const m of muscles.filter(m=>m.userData.side===side && m.userData.label.startsWith('위팔세갈래근'))) {
        const p = m.geometry.getAttribute('position'), v = new Vector3();
        let radius = 0;
        for (let i=0;i<p.count;i++) {
          v.fromBufferAttribute(p,i).applyMatrix4(local);
          if (v.y<1.16) radius = Math.max(radius,Math.hypot(v.x-x,v.z-.076));
        }
        expect(radius,m.userData.label).toBeLessThan(.07);
      }
      for (const [label,bone,l1,l2,r1,r2] of links) {
        const anchor = vertex(find(bone),side==='left' ? l2 : r2);
        if (bone==='어깨뼈') anchor.applyMatrix4(scapula);
        if (bone==='빗장뼈') anchor.applyMatrix4(clavicle);
        if (bone==='위팔뼈') anchor.applyMatrix4(upper);
        if (bone==='자뼈') anchor.applyMatrix4(ulna);
        if (bone==='노뼈') anchor.applyMatrix4(radius);
        const mesh = find(label);
        const gap = vertex(mesh,side==='left' ? l1 : r1).applyMatrix4(mesh.matrix).distanceTo(anchor);
        expect(gap,label+'–'+bone).toBeLessThan(.003);
      }
      expect(find('엄지맞섬근').matrix.equals(hand)).toBe(true);
    }
  }
});

it('흉곽과 견갑대를 잇는 양쪽 근육이 과도하게 팽창하거나 수축하지 않는다',async()=>{
  const meshes = await atlasMeshes();
  const muscles = meshes.filter(m=>/^(등세모근|큰마름근|작은마름근|어깨올림근|작은가슴근|앞톱니근|목빗근)/.test(m.userData.label));
  expect(muscles).toHaveLength(18);
  const checks = muscles.map(mesh=>{
    const shape = measureShape(mesh);
    return {shape,rest:shape().volume,label:mesh.userData.label};
  });
  const apply = bindBenchMuscles(muscles);
  for (const depth of [0,.25,.5,.75,1,.5,0]) {
    apply(benchArms(depth),depth);
    for (const {shape,rest,label} of checks) expect(Math.abs(shape().volume/rest-1),label).toBeLessThan(.05);
  }
});
