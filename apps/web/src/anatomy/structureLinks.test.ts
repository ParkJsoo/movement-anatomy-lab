import { expect, it } from 'vitest';
import { selectionOnMap, atlasFor, linkedSelection, studiesFor } from './structureLinks';
import type { MotionClip, MotionSource, Study } from './motion';
import { validCamera } from './atlas';

function source(hash: string, links: Record<string,string>): MotionSource {
  return { manifestSha256: hash, atlasIndex: { manifestSha256: hash, links } } as MotionSource;
}
const study = {id:'wrist', clips:[source('a', {}), source('b',{FJ1489:'FJ1489'})]} as Study;
function sample(ids: string[]): MotionClip {
  return { structures:ids.map(id => ({id, name:id, layer:'superficial', bounds:[[0,0,0],[1,1,1]], count:3, indices:[0,1,2]})),
    identity:{clip:'test',asset:'test',explanation:'test'}, frameCount:2, fps:24,
    bounds:[[0,0,0],[1,1,1]], writeWorldPositions() {} };
}
const clips: [MotionClip, MotionClip] = [sample([]), sample(['FJ1489'])];

it('부위 태그와 관계없이 표면이 있는 조건으로 연결하고 표시 구조를 다시 확인한다', () => {
  const [link] = studiesFor([study],'FJ1489');
  expect(link.variants).toEqual([1]);
  expect(linkedSelection(study,clips,link.params)).toEqual({variant:1,selected:'FJ1489'});
  expect(() => linkedSelection(study,[clips[0],clips[0]],link.params)).toThrow(/구조/);
  expect(studiesFor([study],'FJ1489M')).toEqual([]);
  expect(studiesFor([study],'constructor')).toEqual([]);
  expect(atlasFor(study.clips[1],'FJ1489')).toBe('FJ1489');
  expect(atlasFor(source('a',{FJ1433:'UM_rectus'}),'UM_rectus')).toBe('FJ1433');
});

it('판본이 다르거나 반대편과 잘못 연결된 색인, 중복 주소와 오래된 링크를 거부한다', () => {
  const stale = {...study.clips[1], manifestSha256:'new'};
  expect(atlasFor(stale,'FJ1489')).toBeUndefined();
  expect(atlasFor(source('a',{FJ1489M:'FJ1489'}),'FJ1489')).toBeUndefined();
  const [link] = studiesFor([study],'FJ1489');
  expect(() => linkedSelection({...study,clips:[study.clips[0],stale]},clips,link.params)).toThrow();
  link.params.append('structure','FJ1489');
  expect(() => linkedSelection(study,clips,link.params)).toThrow();
  expect(linkedSelection(study,clips,new URLSearchParams('study=wrist'))).toBeUndefined();
});

it('지도 복귀 시 유한한 카메라 좌표와 허용 배율만 복원한다', () => {
  expect(validCamera({target:[0,1,2],position:[0,1,3], zoom:2})).toBe(true);
  expect(validCamera({target:[0,1,2],position:[0,1,2], zoom:2})).toBe(false);
  expect(validCamera({target:[0,1,2],position:[0,Infinity,3], zoom:2})).toBe(false);
  expect(validCamera({target:[0,1,2],position:[0,1,3], zoom:31})).toBe(false);
});

it('비교하며 선택한 구조가 없는 조건의 잘못된 색인을 사용하지 않는다', () => {
  expect(selectionOnMap(study, clips, [0,1], 'FJ1489')).toBe('FJ1489');
  expect(selectionOnMap(study, [clips[1],clips[0]], [0,1], 'FJ1489')).toBeUndefined();
  expect(selectionOnMap(study, clips, [0], 'FJ1489')).toBeUndefined();
});

it.each([
  ['FJ1442','UM_vastusLateralis'], ['FJ1443','UM_vastusMedialis'], ['FJ1441','UM_vastusIntermedius'],
])('오른쪽 넓은근 %s의 위치와 원본 구조를 양방향으로 구분한다', (atlas, motion) => {
  const linked = {...study, clips:[source('a',{[atlas]:motion}),source('b',{})]} as Study;
  const [link] = studiesFor([linked],atlas);
  expect(linkedSelection(linked,[sample([motion]),clips[1]],link.params)).toEqual({variant:0, selected:motion});
  expect(atlasFor(linked.clips[0],motion)).toBe(atlas);
  expect(atlasFor(source('a',{[atlas+'M']:motion}),motion)).toBeUndefined();
  expect(atlasFor(source('a',{[atlas]:'UM_quadricepsTendon'}),'UM_quadricepsTendon')).toBeUndefined();
  expect(studiesFor([linked], atlas+'M')).toEqual([]);
});

it('서로 다른 자산에서 복장뼈몸통과 칼돌기를 각각 연결하고 뒤바뀐 색인을 거부한다', () => {
  const paired = source('a', {FJ3178:'Z_sternumBody', FJ3153:'Z_xiphoidProcess'});
  expect(atlasFor(paired,'Z_sternumBody')).toBe('FJ3178');
  expect(atlasFor(paired,'Z_xiphoidProcess')).toBe('FJ3153');
  expect(atlasFor(source('a',{FJ3153:'Z_sternumBody'}),'Z_sternumBody')).toBeUndefined();
});

it('두 번째 조건만 받아도 원래 지도 색인과 실제 표면을 함께 확인한다', () => {
  const [link] = studiesFor([study], 'FJ1489');
  expect(linkedSelection(study, [undefined, clips[1]], link.params)).toEqual({ variant: 1, selected: 'FJ1489' });
  expect(selectionOnMap(study, [undefined, clips[1]], [1], 'FJ1489')).toBe('FJ1489');
  expect(() => linkedSelection(study, [undefined, clips[0]], link.params)).toThrow(/구조/);
});
