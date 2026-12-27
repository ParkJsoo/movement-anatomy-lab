import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { heelTravel, validFloor } from './floor';
import { byId, pelvis, solvePose } from './skeleton';
import { ends, liftHeels, neutral, offsetOf, rotate, setFloor, toggleLock, toggleSupport, translate } from './support';
import { decode, encode } from './history';

const stand=setFloor(neutral).state;
it('양발을 붙이고 앉고 일어날 때 뒤꿈치와 앞발의 위치·방향을 유지한다',()=>{
  let s=stand;
  for(let i=0;i<=60;i++) {
    const y=-10*Math.min(i,60-i);
    const {state,limited}=translate(s,new Vector3(0,y,y*.96));
    expect(limited).toBe(false);
    expect(validFloor(state.pose,0)).toBe(true);
    s=state;
  }
  const shifted=translate(s,new Vector3(50,-150,-155)).state;
  expect(shifted.pose['offset.x']).toBe(50);
  expect(validFloor(shifted.pose,0)).toBe(true);
  expect(translate(stand,new Vector3(0,450,0)).limited).toBe(true);
});

it('뒤꿈치를 올리고 내리는 동안 발가락과 골반이 따라오고 발 앞부분은 남는다',()=>{
  let state=stand;
  for(let i=0;i<=60;i++) {
    const angle=Math.min(i,60-i);
    const r=liftHeels(state,angle);
    state=r.state;
    expect(r.limited).toBe(false);
    expect(validFloor(state.pose,angle)).toBe(true);
    expect(offsetOf(state.pose).distanceTo(heelTravel(angle))).toBeLessThan(.0001);
    const frames=solvePose(state.pose);
    for(const side of ['right','left']) {
      const end=byId.get(side+'.ankle')!;
      const pt=new Vector3(end.center.x,-.055,.188);
      expect(pt.clone().applyMatrix4(frames.get(end)!).distanceTo(pt)).toBeLessThan(1e-6);
      const heel=new Vector3(end.center.x,-.068,.045).applyMatrix4(frames.get(end)!);
      if (i===30) expect(heel.y).toBeGreaterThan(0);
    }
    if(i===30) expect(decode(encode(state))).toEqual(state);
  }
});

it('발 고정·관절 잠금·바닥 모드 충돌, 저장 데이터 오류를 거부한다',()=>{
  expect(setFloor(toggleSupport(neutral,[ends[2]])).limited).toBe(true);
  expect(liftHeels(toggleLock(stand,pelvis),10).limited).toBe(true);
  expect(liftHeels(toggleLock(stand,ends[2]),25).limited).toBe(true);
  expect(rotate(stand,ends[2],0,10).limited).toBe(true);
  expect(setFloor(stand).state.floor).toBeUndefined();
  const saved=JSON.parse(encode(stand));
  for(const bad of [{floor:12},{floor:50},{pose:{...saved.pose,'left.toe0.0':20}}])
    expect(()=>decode(JSON.stringify({...saved,...bad}))).toThrow();
});
