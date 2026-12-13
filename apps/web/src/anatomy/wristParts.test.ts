import { expect, it } from 'vitest';
import type { MotionSource, Study } from './motion';
import { wristSelection } from './wristParts';

it('손목에서 지원하는 오른쪽 구조만 두 판본의 지도 색인으로 확인한다',()=>{
  function source(hash:string):MotionSource {
    const ids=['FJ1496','FJ1478','FJ1489M','FJ3349','FJ3196'];
    const links=Object.fromEntries(ids.map(id=>[id,id]));
    return {manifestSha256:hash,atlasIndex:{manifestSha256:hash,links}} as MotionSource;
  }
  const study={clips:[source('a'),source('b')]} as Study;
  for (const id of ['FJ1478','FJ1489M','FJ3349','FJ1473']) expect(wristSelection(study,[id])).toBeUndefined();
  expect(wristSelection(study,['FJ1478','FJ1496'])).toBe('FJ1496');
  expect(wristSelection(study,['FJ3196'])).toBe('FJ3196');
  study.clips[1].atlasIndex!.links={FJ1496M:'FJ1496'};
  expect(wristSelection(study,['FJ1496'])).toBeUndefined();
  study.clips[1].atlasIndex={manifestSha256:'old',links:{FJ1496:'FJ1496'}};
  expect(wristSelection(study,['FJ1496'])).toBeUndefined();
});
