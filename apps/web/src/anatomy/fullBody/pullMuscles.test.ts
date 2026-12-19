import { Box3, Group, Mesh, Ray, Triangle, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { bindBarGrip } from './barGrip';
import { pullArms } from './pullArms';
import { addLats, bindLats } from './latissimus';
import { bindTeres, teresLayout } from './teresMajor';
import { bindPullMuscles } from './pullMuscles';
import { atlasMeshes, measureShape } from './rigChecks';

// Neighbouring surface and atlas vertices, not anatomical measurements.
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
  ['큰원근','어깨뼈',12,12370,12,6961],
  ['큰원근','위팔뼈',977,541,964,1349],
  ['앞톱니근','갈비뼈7',9476,282,6629,4751],
] as const;

const vertex = (m:Mesh,i:number)=>new Vector3().fromBufferAttribute(m.geometry.getAttribute('position'),i);

it.each([false,true])('풀업 견갑대·팔 근육의 부착, 형상과 되감기 (팔 펴기 %s)',async straight=>{
  const meshes = await atlasMeshes();
  bindBarGrip(meshes);
  const labels = new Set<string>([...links.map(([name])=>name),'부리위팔근']);
  const samples = meshes.filter(m=>labels.has(m.userData.label)).map(m=>{
    const measure = measureShape(m);
    return {mesh:m,measure,volume:measure().volume,label:m.userData.label,start:[] as number[]};
  });
  expect(samples.length).toBe(labels.size*2);
  const update = bindPullMuscles(meshes,straight);
  // Measure the new surface against the volume of the original atlas muscle.
  for (const sample of samples) if (sample.label==='큰원근') sample.measure=measureShape(sample.mesh);
  for (const t of [0,.125,.25,.375,.5,.625,.75,.875,1,.25,0]) {
    const pose = pullArms(t,straight);
    update(pose,t);
    for (const sample of samples) {
      const {widths,volume} = sample.measure();
      expect(Math.abs(volume/sample.volume-1),sample.label+' at '+t).toBeLessThan(.05);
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

it('큰원근의 양 끝 단면과 끝면은 어깨뼈와 위팔뼈의 표면을 따라 움직인다',async()=>{
  const meshes = await atlasMeshes();
  const update = bindTeres(meshes);
  const restByMesh = new Map(meshes.filter(m=>m.userData.label==='큰원근').map(m=>[m,
    Array.from({length:teresLayout.count},(_,i)=>vertex(m,i))]));
  const triangle = new Triangle(), closest = new Vector3();
  for (const side of ['left','right'] as const) {
    const find = (label:string)=>meshes.find(m=>m.userData.side===side && m.userData.label===label)!;
    const teres = find('큰원근');
    const {origin,insertion,count} = teresLayout;
    expect(teres.geometry.getAttribute('position').count).toBe(count);
    for (const [ids,label,joint] of [
      [origin,'어깨뼈','scapula'],[insertion,'위팔뼈','upper'],
    ] as const) {
      const bone = find(label).geometry, pos = bone.getAttribute('position'), index = bone.index!;
      const rest = ids.map(id=>restByMesh.get(teres)![id]);
      expect(rest).toHaveLength(48);
      for (const [i,p] of rest.slice(0,24).entries()) {
        expect(p.equals(rest[i+24])).toBe(true);
        let distance = Infinity;
        for (let j=0;j<index.count;j+=3) {
          triangle.a.fromBufferAttribute(pos,index.getX(j));
          triangle.b.fromBufferAttribute(pos,index.getX(j+1));
          triangle.c.fromBufferAttribute(pos,index.getX(j+2));
          distance = Math.min(distance,triangle.closestPointToPoint(p,closest).distanceTo(p));
        }
        expect(distance).toBeGreaterThan(.0001);
        expect(distance).toBeLessThan(.0004);
      }
      for (const straight of [false,true]) for (const t of [0,.25,.5,.75,1,.5,0]) {
        const pose = pullArms(t,straight);
        update(pose);
        const drift = ids.map((id,i)=>vertex(teres,id).distanceTo(rest[i].clone().applyMatrix4(pose[side][joint])));
        expect(Math.max(...drift)).toBeLessThan(.000001);
      }
    }
  }
});

// Test both sets of edges because a narrow muscle can pierce a large triangle
// without enclosing any of its vertices. Prune the pairs by bounding box first.
function triangles(mesh:Mesh) {
  const index = mesh.geometry.index!;
  return Array.from({length:index.count/3},(_,i)=>{
    const points = [0,1,2].map(j=>vertex(mesh,index.getX(3*i+j)));
    return {points,box:new Box3().setFromPoints(points)};
  });
}

function cross(a:ReturnType<typeof triangles>,b:ReturnType<typeof triangles>) {
  const ray = new Ray(), hit = new Vector3();
  const pierces = (edge:Vector3[],face:Vector3[])=>edge.some((p,i)=>{
    ray.origin.copy(p);
    ray.direction.subVectors(edge[(i+1)%3],p);
    const length = ray.direction.lengthSq();
    ray.direction.normalize();
    return ray.intersectTriangle(face[0],face[1],face[2],false,hit) && hit.distanceToSquared(p)<=length;
  });
  const bounds = new Box3();
  for (const t of b) bounds.union(t.box);
  return a.some(x=>bounds.intersectsBox(x.box) && b.some(y=>x.box.intersectsBox(y.box)
    && (pierces(x.points,y.points) || pierces(y.points,x.points))));
}

it.each([false,true])('큰원근이 광배근과 겨드랑이 인접 근육을 통과하지 않는다 (팔 펴기 %s)',async straight=>{
  const nearby = ['넓은등근','부리위팔근','위팔두갈래근 짧은갈래','큰가슴근 배부분','위팔세갈래근 긴갈래'];
  const model = new Group();
  addLats(model);
  const parts = [...await atlasMeshes(),...model.children.filter((m):m is Mesh=>m instanceof Mesh)]
    .filter(m=>m.userData.side==='left' && [...nearby,'큰원근','위팔뼈','어깨뼈'].includes(m.userData.label));
  const find = (label:string)=>parts.find(m=>m.userData.label===label)!;
  const update = bindPullMuscles(parts,straight), lats = bindLats(parts);
  for (const t of [0,.5,.85,1]) {
    const arm = pullArms(t,straight);
    update(arm,t);
    lats(arm);
    const teres = triangles(find('큰원근'));
    for (const label of nearby) expect(cross(teres,triangles(find(label))),label+' at '+t).toBe(false);
    if (!straight && t>=.85) {
      const biceps = triangles(find('위팔두갈래근 짧은갈래'));
      expect(cross(biceps,triangles(find('위팔세갈래근 긴갈래')))).toBe(false);
    }
  }
});

it.each([false,true])('광배근이 위팔 부착부 주변을 관통하지 않는다 (팔 펴기 %s)',async straight=>{
  const nearby = ['위팔두갈래근 긴갈래','위팔두갈래근 짧은갈래','큰가슴근 배부분',
    '큰가슴근 복장갈비부분','어깨세모근 빗장부분','부리위팔근','큰원근'];
  const model = new Group();
  addLats(model);
  const parts = [...await atlasMeshes(),...model.children.filter((m):m is Mesh=>m instanceof Mesh)]
    .filter(m=>[...nearby,'넓은등근','위팔뼈','어깨뼈'].includes(m.userData.label));
  const update = bindPullMuscles(parts,straight), lats = bindLats(parts);
  // Include the narrow passage by the short head, then the turn under the pec.
  for (const t of straight ? [0,.5,1] : [0,.22,.39,.5,.72,.85,1]) {
    const pose = pullArms(t,straight);
    update(pose,t);
    lats(pose);
    for (const side of ['left','right']) {
      const find = (label:string)=>parts.find(m=>m.userData.side===side && m.userData.label===label)!;
      const lat = triangles(find('넓은등근'));
      for (const label of nearby)
        expect(cross(lat,triangles(find(label))),side+' '+label+' at '+t).toBe(false);
    }
  }
},20000);
