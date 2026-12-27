import { readFileSync } from 'node:fs';
import { Matrix4, Vector2 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { reflect } from '../fullBody/armChain';
import { byId, joints, opposite, segmentFor, segmentMatrix, setAngle, solvePose, type Pose } from './skeleton';
import { reach } from './reach';

const at=(id:string)=>byId.get(id)!;
const identity=new Matrix4();
const point=(pose:Pose,id:string)=>at(id).center.clone().applyMatrix4(solvePose(pose).get(at(id))!);

it('실제 전신 파일의 뼈와 원반을 모두 연결하고 무릎뼈 간격 이외의 첫 자세와 길이를 보존한다',async()=>{
  expect(byId.size).toBe(joints.length);
  const keys=joints.flatMap(j=>j.axes.map(a=>a.key));
  expect(new Set(keys).size).toBe(keys.length);
  const rest=solvePose({});
  const pose=Object.fromEntries(joints.flatMap(j=>j.axes.map(a=>[a.key,a.max])));
  const frames=solvePose(pose);
  const seen=new Set();
  let total=0;
  for (const file of ['body','body-extra']) {
    const bytes=Uint8Array.from(readFileSync('public/anatomy/'+file+'.glb'));
    const {scene}=await new GLTFLoader().parseAsync(bytes.buffer,'');
    scene.traverse(mesh=>{
      const item=mesh.userData;
      if (!item.layer) return;
      const segment=segmentFor({...item,id:mesh.name} as Parameters<typeof segmentFor>[0]);
      if (!['disc','bone'].includes(item.layer)) return expect(segment).toBeUndefined();
      expect(segment,item.label).toBeDefined();
      seen.add(segment!.joint.id);
      total++;
      expect(segmentMatrix(segment!,{},rest)).toEqual(item.area==='knee'?new Matrix4().makeTranslation(0,0,1.7*.001):identity);
      expect(segmentMatrix(segment!,pose,frames).determinant()).toBeCloseTo(1,10);
    });
  }
  expect(total).toBe(204);
  expect([...seen].sort()).toEqual([...byId.keys()].sort());
});

it('관절 축은 부모를 따라가며 반대편과 다른 가지에는 영향이 없다',()=>{
  for (const j of joints) {
    expect(opposite(opposite(j))).toBe(j);
    for(const [i,a] of j.axes.entries()) {
      const q=setAngle({},j,i,999);
      expect(q[a.key]).toBe(a.max);
      expect(setAngle({},j,i,NaN)).toEqual({});
      const frames=solvePose(q);
      expect(frames.get(j)!.equals(identity)).toBe(false);
      if (j.side) {
        expect(frames.get(opposite(j))).toEqual(identity);
        const other=solvePose(setAngle(q,j,i,a.max,true)).get(opposite(j))!;
        expect(other.equals(reflect(frames.get(j)!))).toBe(true);
      }
      for(const child of joints.filter(k=>k.parent===j)) expect(frames.get(child)).toEqual(frames.get(j));
    }
  }
  const bent=setAngle({},at('right.elbow'),0,75);
  const turned=setAngle(bent,at('right.forearm'),0,90);
  expect(solvePose(bent).get(at('right.elbow'))).toEqual(solvePose(turned).get(at('right.elbow')));
  expect(point(bent,'right.wrist').distanceTo(point(turned,'right.wrist'))).toBeGreaterThan(.005);
  expect(point(turned,'right.ankle')).toEqual(point({},'right.ankle'));
});

it.each(['right.wrist','left.ankle'])('%s를 드래그해 가까이 당기고 경계 밖 목표에서도 각도를 제한한다',id=>{
  const joint=at(id);
  const before=point({},id);
  const target=new Vector2(before.x*1000+(joint.side==='right'?-130:110),before.y*1000+180);
  const move=(t:Vector2)=>reach({},joint,t,p=>new Vector2(p.x*1000,p.y*1000));
  const pose=move(target);
  const after=point(pose,id);
  expect(new Vector2(after.x*1000,after.y*1000).distanceTo(target)).toBeLessThan(12);
  expect(point(pose,opposite(joint).id)).toEqual(point({},opposite(joint).id));
  for (const [key,v] of Object.entries(move(new Vector2(5000,-3000)))) {
    const axis=joints.flatMap(j=>j.axes).find(a=>a.key===key)!;
    expect(v).toBeGreaterThanOrEqual(axis.min);
    expect(v).toBeLessThanOrEqual(axis.max);
  }
});

it.each(['right.wrist','right.ankle'])('%s를 조금씩 올릴 때 화면 밖 깊이로 튀지 않는다',id=>{
  for (const dim of ['x','z'] as const) {
    const project=(p:import('three').Vector3)=>new Vector2(p[dim]*1000,p.y*1000);
    let pose:Pose={}, last=point(pose,id);
    const target=project(last);
    for(let step=0;step<20;step++) {
      target.y+=5;
      pose=reach(pose,at(id),target,project);
      const p=point(pose,id);
      expect(last.distanceTo(p)).toBeLessThan(.09);
      last=p;
    }
    expect(project(last).y).toBeGreaterThan(target.y-25);
  }
});
