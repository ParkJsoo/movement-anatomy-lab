import { expect, it, vi } from 'vitest';
import { motions, searchExercises, searchStructures } from './motions';
import { observation, structureLinks, surfaceIndex } from './motionStructures';

it.each([
  ['대흉근',['bench-press']], ['견갑골',['pull-up','scapular-pull-up','bench-press']],
  ['햄스트링',['deadlift','squat','hanging-leg-raise']],
  ['장골근',['hanging-knee-raise','hanging-leg-raise']],
  ['슬개골',['squat','deadlift','hanging-knee-raise']],
  ['광배근',['pull-up','scapular-pull-up']],
] as const)('%s 검색은 홈과 운동 목록에 같은 관찰 링크를 제공한다',(query,ids)=>{
  const links = searchStructures(query);
  expect(links.map(link=>link.id).sort()).toEqual([...ids].sort());
  expect(searchExercises(query).map(link=>link.href)).toEqual(links.map(link=>link.href));
});

it('구조 연결을 한 번 등록하면 새 운동도 모델 다운로드 없이 같은 검색을 쓴다',()=>{
  const load = vi.fn();
  const next = {...motions[0],id:'example',structures:['큰가슴근'],load};
  expect(structureLinks([next],'오른쪽 대흉근 쇄골부')[0].href).toEqual('/?motion=example&structure=FJ1447');
  expect(structureLinks([next],'왼쪽 큰가슴근').at(0)?.detail).toBe('왼쪽 큰가슴근');
  expect(structureLinks([next],'어깨뼈')).toEqual([]);
  expect(load).not.toHaveBeenCalled();
});

it('양쪽 근육과 갈래를 함께 강조하고 누락, 혼합 및 중복 링크는 무시한다',()=>{
  const press = motions.find(m=>m.id==='bench-press')!;
  const items = surfaceIndex.map(({item})=>({...item,fit:pressFit()}));
  function pressFit() {return {span:1,center:[0,0,0] as [number,number,number]};}
  const params = new URL(searchStructures('대흉근')[0].href,location.href).searchParams;
  const result = observation(press,params,items)!;
  expect(result.ids).toHaveLength(6);
  expect(observation(press,params,items.filter(item=>item.id!=='FJ1447'))).toBeUndefined();
  expect(observation(motions[0],params,items)).toBeUndefined();
  for (const suffix of ['&observe=FJ1447','&structure=FJ1447','&view=lats',',FJ1447',',unknown'])
    expect(observation(press,new URLSearchParams(params+suffix),items)).toBeUndefined();
});

it.each([['왼쪽 광배근','left'],['right latissimus dorsi','right']])('운동에 추가된 근육도 쪽을 구별한다 (%s)',(query,side)=>{
  expect(searchStructures(query).map(row=>row.href)).toEqual(['pull-up','scapular-pull-up']
    .map(id=>'/?motion='+id+'&structure=latissimus-'+side));
});

it('같은 모델을 공유하는 운동에서 새로고침해도 관찰 대상을 유지한다',()=>{
  const pair = motions.filter(row=>row.id.endsWith('pull-up'));
  const params = new URL(searchStructures('상완이두근')[0].href,location.href).searchParams;
  const items = surfaceIndex.map(({item})=>({...item,fit:{span:1,center:[0,0,0] as [number,number,number]}}));
  expect(observation(pair[1],params,items,pair)?.ids).toHaveLength(4);
});
