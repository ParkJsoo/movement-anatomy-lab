import { expect, it } from 'vitest';
import { deviationEntryAngle } from './deviationEntry';
import type { Study } from './motion';

const study = {
  id: 'wrist-deviation',
  clips: [
    '7b4bad6b68b9e60141b4adcefac9ec978f5b5b7cf42f2fab82c4580ae1b72c56',
    '2f6e7233f3d36f969d3da50b0cf83e62f8974ca741c88050a58aff6cfb904581',
  ].map(manifestSha256 => ({manifestSha256, starts:[0,1,48,65,120]})),
} as Study;

it('손목 기울이기의 양방향 중간 자세와 끝 유지 및 복귀 각도를 전달한다',()=>{
  for (const variant of [0,1] as const) {
    const angle=(frame:number)=>deviationEntryAngle(study,variant,frame);
    const limit=variant===0?12:-18;
    expect([0,24,48,64,92,120].map(angle)).toEqual([0,limit/2,limit,limit,limit/2,0]);
    expect(angle(8)).toBeCloseTo(limit*2/27,6);
    expect(angle(72)).toBeCloseTo(limit*324/343,6);
    for (const bad of [-1,0.5,121,NaN]) expect(angle(bad)).toBeUndefined();
  }
});

it('기울이기 순서·판본·단계가 바뀌면 각도를 추정하지 않는다',()=>{
  const [a,b]=study.clips;
  expect(deviationEntryAngle({...study,id:'wrist-motion'},0,0)).toBeUndefined();
  expect(deviationEntryAngle({...study,clips:[b,a]},1,0)).toBeUndefined();
  expect(deviationEntryAngle({...study,clips:[a,{...b,manifestSha256:'a'.repeat(64)}]},0,0)).toBeUndefined();
  expect(deviationEntryAngle({...study,clips:[{...a,starts:[0,1,48,66,120]},b]},1,0)).toBeUndefined();
});
