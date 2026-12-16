import { type Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { bindBarGrip } from './barGrip';
import { pullArms } from './pullArms';
import { bindPullMuscles } from './pullMuscles';
import { atlasMeshes, measureShape } from './rigChecks';

// Neighbouring vertices in the two GLBs, not anatomical measurements.
// Muscle and bone index, for the left side then the right.
const links = [
  ['등세모근 위부분','빗장뼈',419,268,355,199],
  ['등세모근 위부분','뒤통수뼈',2132,3793,3358,3084],
  ['등세모근 중간부분','어깨뼈',260,1486,122,11172],
  ['등세모근 아래부분','어깨뼈',141,2911,46,6176],
  ['등세모근 아래부분','등뼈9',3156,693,3155,694],
  ['큰마름근','어깨뼈',276,13813,816,964],
  ['큰마름근','등뼈4',3541,563,3541,563],
  ['작은마름근','어깨뼈',192,13136,192,426],
  ['작은가슴근','어깨뼈',390,7728,37,7989],
  ['작은가슴근','갈비뼈3',4422,2971,4418,683],
  ['앞톱니근','어깨뼈',24375,12974,24110,1599],
  ['어깨올림근','어깨뼈',86,10798,41,1092],
  ['어깨올림근','고리뼈',1602,1022,1602,11],
  ['위팔두갈래근 짧은갈래','어깨뼈',892,4556,892,10835],
  ['어깨세모근 빗장부분','빗장뼈',750,526,793,161],
  ['어깨세모근 빗장부분','위팔뼈',166,1212,119,807],
  ['어깨세모근 봉우리부분','어깨뼈',535,1197,494,12308],
  ['어깨세모근 봉우리부분','위팔뼈',227,1356,202,745],
  ['어깨세모근 가시부분','어깨뼈',608,760,927,1761],
  ['어깨세모근 가시부분','위팔뼈',205,1468,210,859],
  ['큰가슴근 빗장부분','빗장뼈',814,470,889,427],
  ['큰가슴근 빗장부분','위팔뼈',60,900,3,862],
  ['위팔세갈래근 긴갈래','어깨뼈',642,2687,636,13027],
  ['위팔세갈래근 긴갈래','자뼈',3,217,145,4],
  ['위팔두갈래근 긴갈래','어깨뼈',663,3170,662,9070],
  ['위팔두갈래근 긴갈래','노뼈',26,201,15,303],
  ['위팔근','자뼈',333,305,277,100],
  ['위팔근','위팔뼈',692,1543,625,653],
  ['큰원근','어깨뼈',397,12370,397,6961],
  ['큰원근','위팔뼈',50,541,48,1349],
  ['앞톱니근','갈비뼈7',9476,282,6629,4751],
] as const;

const vertex = (m:Mesh,i:number)=>new Vector3().fromBufferAttribute(m.geometry.getAttribute('position'),i);

it.each([false,true])('풀업 견갑대·팔 근육의 부착, 형상과 되감기 (팔 펴기 %s)',async straight=>{
  const meshes = await atlasMeshes();
  bindBarGrip(meshes);
  const samples = meshes.filter(m=>links.some(([label])=>m.userData.label===label)).map(m=>{
    const measure = measureShape(m);
    return {measure,rest:measure(),label:m.userData.label,start:[] as number[]};
  });
  expect(samples.length).toBe(new Set(links.map(([name])=>name)).size*2);
  const update = bindPullMuscles(meshes,straight);
  for (const t of [0,.125,.25,.375,.5,.625,.75,.875,1,.25,0]) {
    const pose = pullArms(t,straight);
    update(pose,t);
    for (const sample of samples) {
      const {widths,volume} = sample.measure();
      expect(Math.abs(volume/sample.rest.volume-1),sample.label+' at '+t).toBeLessThan(.05);
      if (!sample.start.length) sample.start=widths;
      else if (t===0) expect(widths).toEqual(sample.start);
      if (t===1 && /^(등세모근|큰마름근|큰원근|어깨세모근)/.test(sample.label)) {
        const rms = Math.sqrt(widths.reduce((s,v,i)=>s+(v-sample.start[i])**2,0)/widths.length);
        expect(rms,sample.label).toBeGreaterThan(.00065);
      }
    }
    for (const side of ['left','right'] as const) {
      const find = (name:string)=>meshes.find(m=>m.userData.label===name && (!m.userData.side || m.userData.side===side))!;
      const {upper,ulna,radius,hand,scapula,clavicle}=pose[side];
      const bones = {위팔뼈:upper,자뼈:ulna,노뼈:radius,어깨뼈:scapula,빗장뼈:clavicle};
      for (const [label,bone,l1,l2,r1,r2] of links) {
        const anchor = vertex(find(bone),side==='left' ? l2 : r2);
        if (bone in bones) anchor.applyMatrix4(bones[bone as keyof typeof bones]);
        const m = find(label);
        const gap = vertex(m,side==='left' ? l1 : r1).applyMatrix4(m.matrix).distanceTo(anchor);
        expect(gap,label+'–'+bone+' at '+t).toBeLessThan(.003);
      }
      // A long-head arc can bow far away from the arm despite intact endpoints.
      const local = upper.clone().invert();
      const p = find('위팔세갈래근 긴갈래').geometry.getAttribute('position'), v=new Vector3();
      let reach = 0;
      for (let i=0;i<p.count;i++) {
        v.fromBufferAttribute(p,i).applyMatrix4(local);
        if (v.y>1.08 && v.y<1.245) reach=Math.max(reach,Math.hypot(Math.abs(v.x)-.198,v.z-.076));
      }
      expect(reach).toBeLessThan(.07);
      expect(find('엄지맞섬근').matrix.equals(hand)).toBe(true);
      expect(find('굽힘근지지띠').matrix.equals(hand)).toBe(true);
    }
  }
});
