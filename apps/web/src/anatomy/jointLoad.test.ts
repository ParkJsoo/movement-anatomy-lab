import { describe, expect, it } from 'vitest';
import { difference, examplePair, loadRole, type Action, type Load, type Phase } from './jointLoad';

describe('같은 자세에서 가정한 관절 부하',()=>{
  const phases:Phase[]=['flex','hold','extend'];
  it.each([
    ['extend','flex',['concentric','isometric','eccentric']],
    ['extendMore','flex',['concentric','isometric','eccentric']],
    ['flex','extend',['eccentric','isometric','concentric']],
    ['flexMore','extend',['eccentric','isometric','concentric']],
  ] as const)('%s 방향에 필요한 근육군은 운동 방향과 별개다',(load,required,tasks)=>{
    for (const selected of ['flex','extend',null] as const) {
      phases.forEach((phase,i)=>{
        const relation=!selected ? 'bone' : selected===required ? 'supports' : 'opposes';
        expect(loadRole({load,phase},selected)).toEqual({required,task:tasks[i],relation});
      });
    }
  });

  it('미선택에서는 뼈를 선택한 것으로 보지 않고 근육군의 작용만 보여준다',()=>{
    const [condition]=examplePair('motion',undefined);
    expect(loadRole(condition,undefined)).toEqual({
      required:'flex',task:'concentric',relation:'unselected',
    });
    expect(loadRole(condition,null).relation).toBe('bone');
  });

  it('외부 모멘트가 상쇄돼도 휴식이나 근활성 0으로 해석하지 않는다',()=>{
    for (const phase of phases) for (const action of ['flex','extend',null] as const)
      expect(loadRole({load:'balanced',phase},action)).toEqual({
        required:null,task:'unknown',relation:action ? 'unknown' : 'bone',
      });
  });

  it.each(['flex','extend',null] as const)('빠른 예시마다 한 가지 조건만 바꾼다 (%s)',action=>{
    const roles=(key:'direction'|'motion'|'size')=>examplePair(key,action).map(c=>loadRole(c,action));
    const direction=roles('direction');
    expect(direction[0].required).not.toBe(direction[1].required);
    expect(direction.map(r=>r.task)).toEqual(['isometric','isometric']);
    const motion=roles('motion');
    expect(motion.map(r=>r.required)).toEqual([action??'flex',action??'flex']);
    expect(motion.map(r=>r.task)).toEqual(['concentric','eccentric']);
    const [a,b]=examplePair('size',action);
    expect(a.phase).toBe(b.phase);
    expect(a.load).not.toBe(b.load);
    expect(roles('size')[0]).toEqual(roles('size')[1]);
    expect(difference([a,b])).toContain('더 강한 부하');
  });

  it('동일 조건과 함께 바뀐 조건을 구분한다',()=>{
    const a={load:'extend' as Load,phase:'flex' as Action};
    expect(difference([a,a])).toContain('같아요');
    expect(difference([a,{load:'flexMore',phase:'extend'}])).toContain('근육군도 바뀌어요');
    expect(difference([{...a,load:'balanced'},a])).toContain('상쇄');
    expect(difference([a,{load:'extendMore',phase:'hold'}])).toContain('역할이 달라져요');
  });
});
