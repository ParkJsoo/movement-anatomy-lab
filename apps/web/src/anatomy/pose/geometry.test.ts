import { readFileSync } from 'node:fs';
import { Vector3, type Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { crossings, surface, type Surface } from '../../authoring/surface';
import { byId, segmentFor, segmentMatrix, solvePose, type Pose } from './skeleton';
import { neutral, rotate, toggleLock, ends, toggleSupport, translate } from './support';

const data=Uint8Array.from(readFileSync('public/anatomy/body.glb'));
const {scene}=await new GLTFLoader().parseAsync(data.buffer,'');
function part(side:string,label:string) {
  const mesh=scene.children.find(m=>m.userData.side===side && m.userData.label===label) as Mesh;
  const region=surface(mesh);
  const segment=segmentFor(mesh.userData as Parameters<typeof segmentFor>[0])!;
  return {region,set(pose:Pose,frames:ReturnType<typeof solvePose>) {
    mesh.matrix.copy(segmentMatrix(segment,pose,frames));
    region.update();
  }};
}

// A vertex pair is an upper bound on the separation, not cartilage thickness.
function close(a:Surface,b:Surface,mm:number) {
  const limit=(mm/1000)**2;
  const min=b.root.box.clone().expandByScalar(mm/1000);
  return a.vertices.some(p=>min.containsPoint(p) && b.vertices.some(q=>p.distanceToSquared(q)<limit));
}
it.each(['left','right'])('%s 무릎뼈가 깊은 굽힘에서도 넙다리뼈에 가깝고 정강뼈와 교차하지 않는다',side=>{
  const [knee,thigh,shin]=['무릎뼈','넙다리뼈','정강뼈'].map(label=>part(side,label));
  for(let i=0;i<=130;i+=5) {
    const pose={'pelvis.1':10,[side+'.hip.1']:i*.7,[side+'.hip.2']:12,[side+'.knee.0']:i};
    const frames=solvePose(pose);
    for(const item of [knee,thigh,shin]) item.set(pose,frames);
    expect(crossings(knee.region,thigh.region).value).toBe(0);
    expect(crossings(knee.region,shin.region).value).toBe(0);
    expect(close(knee.region,thigh.region,3.5)).toBe(true);
  }
});
it.each(['left','right'])('%s 팔을 올리고 내릴 때 어깨뼈·위팔뼈의 교차를 피하고 잠금을 지킨다',side=>{
  const [blade,arm,clavicle]=['어깨뼈','위팔뼈','빗장뼈'].map(label=>part(side,label));
  const j=byId.get(side+'.shoulder')!;
  let state=neutral;
  for (let i=0;i<=280;i+=5) {
    state=rotate(state,j,0,Math.min(i,280-i)).state;
    const frames=solvePose(state.pose);
    for(const item of [blade,arm,clavicle]) item.set(state.pose,frames);
    expect(crossings(arm.region,blade.region).value).toBe(0);
    expect(crossings(arm.region,clavicle.region).value).toBe(0);
    expect(close(arm.region,blade.region,5)).toBe(true);
  }
  for(const v of Object.values(state.pose)) expect(v).toBeCloseTo(0,8);
  const locked=toggleLock(neutral,j.parent!);
  expect(rotate(locked,j,0,140).state.pose[side+'.scapula.0']).toBeUndefined();
  expect(rotate(neutral,j,0,140,false,false).state.pose).toEqual({[side+'.shoulder.0']:140});
});

it('양손을 머리 위에 고정하고 골반을 올리고 내릴 때 위팔뼈가 어깨뼈를 피한다',()=>{
  const [blade,arm]=['어깨뼈','위팔뼈'].map(label=>part('left',label));
  const up=rotate(neutral,byId.get('left.shoulder')!,0,140,true).state;
  let state=toggleSupport(up,ends.slice(0,2));
  for(let i=0;i<=40;i++) {
    const step=translate(state,new Vector3(0,5*Math.min(i,40-i),0));
    expect(step.limited).toBe(false);
    state=step.state;
    const frames=solvePose(state.pose);
    for(const item of [blade,arm]) item.set(state.pose,frames);
    expect(crossings(arm.region,blade.region).value).toBe(0);
  }
});

it('뒤꿈치 들기에서 양발의 뼈가 바닥을 뚫지 않고 목말뼈가 정강뼈와 종아리뼈를 피한다',async()=>{
  const {setFloor,liftHeels}=await import('./support');
  const {floorY}=await import('./floor');
  const standing=setFloor(neutral).state;
  for(const side of ['left','right']) {
    const foot=scene.children.filter(m=>m.userData.side===side && m.userData.area==='ankle-foot' &&
      m.userData.layer==='bone').map(m=>part(side,m.userData.label));
    expect(foot.length).toBeGreaterThan(20);
    const [talus,tibia,fibula]=['목말뼈(거골)','정강뼈','종아리뼈'].map(label=>part(side,label));
    for(let angle=0;angle<=30;angle+=2) {
      const {pose}=liftHeels(standing,angle).state;
      const frames=solvePose(pose);
      for (const bone of [...foot,talus,tibia,fibula]) bone.set(pose,frames);
      expect(crossings(talus.region,tibia.region).value+crossings(talus.region,fibula.region).value).toBe(0);
      const y=Math.min(...foot.map(p=>p.region.root.box.min.y*1000));
      expect(y).toBeGreaterThanOrEqual(floorY);
      expect(y).toBeLessThan(floorY+2);
    }
  }
});
