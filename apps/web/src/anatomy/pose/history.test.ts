import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { byId } from './skeleton';
import { ends, neutral, rotate, toggleLock, toggleSupport, translate, type Posture } from './support';
import { decode, encode, history, initial } from './history';

const change=(v:number)=>(p:Posture)=>rotate(p,byId.get('right.elbow')!,0,v).state;
it('한 번 끌 때 한 단계만 남기고 취소·다시 실행·초기화를 구별한다',()=>{
  const start=history(initial,'begin');
  const drag=history(history(start,change(30)),change(60));
  expect(history(drag,'cancel')).toEqual(initial);
  const done=history(drag,'end');
  expect(done.past).toHaveLength(1);
  const undo=history(done,'undo');
  expect(undo.current).toEqual(neutral);
  expect(history(undo,'redo')).toEqual(done);
  expect(history(undo,change(70)).future).toHaveLength(0);
  expect(history(history(done,()=>neutral),'undo').current).toEqual(done.current);
});
it('같은 판본의 유효한 관절 각도만 복원한다',()=>{
  const pose=change(65)(neutral);
  expect(decode(encode(pose))).toEqual(pose);
  for (const value of ['{','null','{"version":"old","pose":{}}',encode({...neutral,pose:{unknown:2}}),
    encode({...neutral,pose:{'right.elbow.0':-1}}),encode({...neutral,pose:{'right.elbow.0':Infinity}})])
    expect(()=>decode(value)).toThrow();
});

it('기존 각도 저장본을 읽고 새 자세의 이동·잠금·지지점까지 함께 되돌린다',()=>{
  const old=decode('{"version":"atlas-498dd0e-joints-1","pose":{"right.elbow.0":65}}');
  expect(old).toEqual(change(65)(neutral));
  const pinned=toggleLock(toggleSupport(old,ends.slice(2)),byId.get('right.elbow')!);
  const moved=translate(pinned,new Vector3(30,-170,-100)).state;
  expect(decode(encode(moved))).toEqual(moved);
  const restored=history(history(initial,()=>pinned),()=>decode(encode(moved)));
  expect(history(restored,'undo').current).toEqual(pinned);
  const data=JSON.parse(encode(moved));
  for (const bad of [{locked:['fake']},{supports:[...data.supports,...data.supports]},
    {supports:[{...data.supports[0],target:[0,0,0]}]},{supports:[{...data.supports[0],up:[0,0,0]}]},
    {pose:{'offset.y':2000}}]) expect(()=>decode(JSON.stringify({...data,...bad}))).toThrow();
});

it('한 번의 제스처로 시작 각도에 돌아오면 다시 실행 기록이 남는다',()=>{
  const back=history(history(initial,change(60)),'undo');
  const start=history(back,'begin');
  const unchanged=history(history(history(start,change(30)),change(0)),'end');
  expect(unchanged).toEqual(back);
  expect(history(unchanged,'redo').current).toEqual(change(60)(neutral));
});
