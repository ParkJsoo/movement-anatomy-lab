import { expect, it } from 'vitest';
import { byId, setAngle, type Pose } from './skeleton';
import { decode, encode, history, initial } from './history';

const change=(v:number)=>(p:Pose)=>setAngle(p,byId.get('right.elbow')!,0,v);
it('한 번 끌 때 한 단계만 남기고 취소·다시 실행·초기화를 구별한다',()=>{
  const start=history(initial,'begin');
  const drag=history(history(start,change(30)),change(60));
  expect(history(drag,'cancel')).toEqual(initial);
  const done=history(drag,'end');
  expect(done.past).toHaveLength(1);
  const undo=history(done,'undo');
  expect(undo.current).toEqual({});
  expect(history(undo,'redo')).toEqual(done);
  expect(history(undo,change(70)).future).toHaveLength(0);
  expect(history(history(done,()=>({})),'undo').current).toEqual(done.current);
});
it('같은 판본의 유효한 관절 각도만 복원한다',()=>{
  const pose=change(65)({});
  expect(decode(encode(pose))).toEqual(pose);
  for (const value of ['{','null','{"version":"old","pose":{}}',encode({unknown:2}),
    encode({'right.elbow.0':-1}),encode({'right.elbow.0':Infinity})])
    expect(()=>decode(value)).toThrow();
});
