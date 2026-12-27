import { readFileSync } from 'node:fs';
import { CylinderGeometry, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { crossings, surface } from '../../authoring/surface';
import { center } from '../fullBody/barGrip';
import { bodyRise, changeBar, poseScene, pullForRise, setBar, shaft } from './bar';
import { decode, encode, history, initial } from './history';
import { byId, pelvis, segmentFor } from './skeleton';
import { ends, neutral, rotate, setFloor, toggleLock, toggleSupport, translate } from './support';

const start=translate(neutral,new Vector3(185,-112,154)).state;
const hang=setBar(start).state;

it('철봉에서는 지지·잠금 충돌과 쥐지 않은 손으로 당기기를 막고 놓을 때 상체 자세를 복원한다',()=>{
  for(const j of [pelvis,'lumbar','chest','right.forearm','left.finger4','right.shoulder'].map(j=>typeof j==='string'?byId.get(j)!:j)) {
    expect(setBar(toggleLock(start,j)).limited).toBe(true);
    expect(toggleLock(hang,j)).toBe(hang);
    expect(rotate(hang,j,0,10).limited).toBe(true);
  }
  expect(setBar(rotate(start,pelvis,1,8).state).limited).toBe(true);
  expect(setBar(toggleSupport(start,ends)).limited).toBe(true);
  expect(setBar(setFloor(neutral).state).limited).toBe(true);
  expect(setFloor(hang).limited).toBe(true);
  expect(toggleSupport(hang,ends)).toBe(hang);
  expect(changeBar(changeBar(hang,'grip',75).state,'pull',50).limited).toBe(true);
  expect(changeBar(changeBar(hang,'pull',1).state,'grip',99).limited).toBe(true);
  const arm=rotate(start,byId.get('left.shoulder')!,0,125).state;
  const knee=byId.get('right.knee')!;
  const edited=rotate(setBar(arm).state,knee,0,45).state;
  expect(setBar(edited).state).toEqual(rotate(arm,knee,0,45).state);
});

it('저장과 실행 취소는 철봉 조작을 보존하고 모순된 지지는 받지 않는다',()=>{
  const before=history(initial,setBar);
  const after=history(before,s=>changeBar(s,'pull',65));
  expect(history(after,'undo').current).toEqual(before.current);
  expect(decode(encode(after.current))).toEqual(after.current);
  expect(()=>decode(encode({...hang,bar:{grip:30,pull:40}}))).toThrow();
  expect(()=>decode(encode({...hang,locked:['left.wrist']}))).toThrow();
  expect(()=>decode(encode({...hang,bar:{grip:101,pull:0}}))).toThrow();
  const old=setFloor(neutral).state;
  expect(decode(encode(old).replace('bar-4','contact-3'))).toEqual(old);
});

it('골반을 끌어 올리고 내리는 동안 양쪽 그립 중심이 철봉 위에 고정된다',()=>{
  for(let i=0;i<=200;i++){
    const pull=Math.min(i,200-i);
    expect(pullForRise(bodyRise(pull))).toBe(pull);
    const {frames}=poseScene(changeBar(hang,'pull',pull).state);
    for(const j of ends.slice(0,2)) {
      const sign=j.side==='right'?-1:1;
      const grip=center.clone();
      grip.x*=sign;
      grip.applyMatrix4(frames.get(j)!).multiplyScalar(1000);
      expect(grip.distanceTo(shaft(start.pose).add(new Vector3(sign*345,0,0)))).toBeLessThan(.001);
    }
  }
});

it('두 손의 뼈가 쥐기와 당기기 도중 철봉 표면을 뚫지 않는다',async()=>{
  const bar=new Mesh(new CylinderGeometry(.014,.014,1.2,32));
  bar.matrix.makeRotationZ(Math.PI/2).setPosition(shaft(start.pose).multiplyScalar(.001));
  const rod=surface(bar);
  const hands=[];
  for(const file of ['body','body-extra']) {
    const bytes=Uint8Array.from(readFileSync('public/anatomy/'+file+'.glb'));
    const {scene}=await new GLTFLoader().parseAsync(bytes.buffer,'');
    for(const item of scene.children) {
      if(item.userData.area!=='wrist-hand'||item.userData.layer!=='bone') continue;
      const segment=segmentFor(item.userData as Parameters<typeof segmentFor>[0])!;
      hands.push({segment,item,region:surface(item as Mesh)});
    }
  }
  expect(hands).toHaveLength(54);
  for(let i=0;i<=200;i+=5) {
    const {matrix}=poseScene(changeBar(hang,i<=100?'grip':'pull',i<=100?i:i-100).state);
    for(const {segment,item,region} of hands) {
      item.matrix.copy(matrix(segment));
      expect(item.matrix.determinant()).toBeCloseTo(1,8);
      region.update();
      expect(crossings(region,rod).value,item.userData.label+' '+i).toBe(0);
    }
  }
});
