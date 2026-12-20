import { expect, it } from 'vitest';
import { areaNames, muscleAliases, muscleGroups, unmodeled } from './anatomyTerms';
import { findSurfaces } from './atlasSearch';
import { surfaceIndex } from './motionStructures';
import { discover, motions, searchExercises } from './motions';

const ids = (query:string)=>searchExercises(query).map(row=>row.exercise.id);
const raises = ['hanging-knee-raise','hanging-leg-raise'];
const pulls = ['pull-up','scapular-pull-up'];

it.each([
  ['등 운동',pulls],['등운동',pulls],['가슴 운동',['bench-press']],
  ['어깨  운동',['bench-press',...pulls]],['상체 운동',['bench-press',...pulls]],
  ['하체운동',['squat','deadlift']],['코어 운동',raises],['복부',raises],
  ['종아리',['squat']],['비복근',['squat']],['복근',raises],['복근 운동',raises],
  ['척추기립근',['deadlift']],['이두근',['pull-up']],['삼두',['bench-press']],
  ['대퇴이두근',['deadlift','hanging-leg-raise','squat']],['둔근',['squat','deadlift']],
  ['목',[]],['없는 운동',[]],['팔굽혀펴기',[]],['랫풀다운',[]],['바벨 로우',[]],
] as const)('%s는 연결된 운동만 찾는다',(term,expected)=>{
  expect(ids(term)).toEqual(expected);
});

it('부위와 관찰 구조, 넓은 운동 분류를 별개로 탐색한다',()=>{
  expect(ids('엉덩이')).toEqual(ids('고관절'));
  expect(ids('골반')).toEqual(['squat','deadlift',...raises]);
  expect(motions.every(m=>m.topic)).toBe(true);
  for (const {id,label} of areaNames) {
    const entries = motions.filter(m=>m.areas.includes(id));
    expect(ids(label)).toEqual(entries.map(m=>m.id));
    expect(searchExercises(label+' 운동').map(row=>row.href)).toEqual(entries.map(m=>'/?motion='+m.id));
  }
});

it('등록된 근육 묶음과 별칭을 실제 전신 구조의 좌우 및 갈래와 대조한다',()=>{
  const roots = (term:string)=>[...new Set(findSurfaces(surfaceIndex,term).map(row=>row.item.label.split(' ')[0]))].sort();
  for (const group of muscleGroups) {
    for (const term of [group.label,...group.names]) expect(roots(term),term).toEqual([...group.roots].sort());
  }
  for (const [name,aliases] of muscleAliases) {
    for (const term of aliases) expect(ids(term),term).toEqual(ids(name));
  }
  expect(searchExercises('왼쪽 복근').map(row=>row.href)).toEqual(raises.map(id=>'/?motion='+id+'&structure=FJ1452M'));
  expect(searchExercises('오른쪽 이두근 장두')[0].href).toBe('/?motion=pull-up&structure=FJ1478');
  expect(searchExercises('복근').map(row=>row.detail)).toEqual(['배바깥빗근','배바깥빗근']);
  expect(searchExercises('척추기립근')[0].detail).toBe('가장긴근 가슴부분');
  const calf = surfaceIndex.filter(row=>row.item.area==='calf');
  expect(findSurfaces(calf,'복근')).toEqual([]);
  expect(findSurfaces(calf,'왼쪽 복근')).toEqual([]);
  expect(findSurfaces(surfaceIndex,'복근 왼쪽').map(row=>row.item.id)).toEqual(['FJ1452M']);
});

it('없는 근육을 다른 근육으로 대체하지 않고 인접 부위로 안내한다',()=>{
  for (const item of unmodeled) for (const name of item.names) {
    expect(discover(name)).toMatchObject({surfaces:[],results:[],missing:{area:{id:'abdomen'}}});
  }
});

it('쪽을 지정한 부위에서는 운동 범위를 유지하고 해당 쪽 구조만 찾는다',()=>{
  for (const name of ['팔꿈치','종아리','손목','어깨']) {
    expect(ids('오른쪽 '+name)).toEqual(ids(name));
    expect(ids('왼쪽 '+name+' 운동')).toEqual(ids(name));
    const surfaces = findSurfaces(surfaceIndex,'좌측 '+name);
    expect(surfaces.length).toBeGreaterThan(0);
    expect(surfaces.every(row=>row.item.side==='left')).toBe(true);
  }
  expect(ids('오른쪽 종아리')).toEqual(['squat']);
  expect(discover('왼쪽 복직근').missing?.area.id).toBe('abdomen');
});

it('척추는 목뼈부터 엉치뼈와 원반까지 검색하며 몸통 전체로 확장하지 않는다',()=>{
  const {surfaces,results} = discover('척추');
  expect(surfaces.map(item=>item.label)).toEqual(expect.arrayContaining(['고리뼈','목뼈7','등뼈1','허리뼈5','엉치뼈']));
  expect(surfaces.some(s=>s.layer==='disc')).toBe(true);
  expect(surfaces.every(s=>s.layer==='disc' || s.layer==='bone')).toBe(true);
  expect(results).toEqual([]);
});
