import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { BodyHome } from './BodyHome';
import { type Surface } from './atlas';
import { commonPalm, commonThumb } from './elbowEditions';
import type { Study } from './motion';
import { useStudies } from './useStudies';

vi.mock('./useStudies', () => ({ useStudies:vi.fn() }));
vi.mock('./AtlasView', () => ({
  AtlasView: ({onSelect}:{onSelect:(item:Surface,point?:number[])=>void}) => {
    const radius:Surface = {
      id:'FJ3349', label:'노뼈', en:'radius', layer:'bone', side:'right', area:'forearm',
      fit:{center:[0,0,0], span:1},
    };
    return <>
      <button onClick={()=>onSelect(radius,[-210,1054,77])}>팔꿈치 쪽 선택</button>
      <button onClick={()=>onSelect(radius,[-257,810,127])}>손목 쪽 선택</button>
      <button onClick={()=>onSelect({...radius,area:'knee',label:'무릎뼈',id:'FJ3381'})}>무릎 선택</button>
    </>;
  },
}));

function clip({manifest,identity}:typeof commonPalm):Study['clips'][number] {
  return {manifest, manifestSha256:manifest, identity, label:'', condition:'', starts:[0,1,48,65,120],
    atlasIndex:{manifestSha256:manifest, links:{FJ3349:'FJ3349'}}};
}

const elbow:Study = {
  id:'elbow-flexion', label:'팔꿈치 굽힘', region:'팔꿈치', bodyAreas:['elbow'],
  observation:'', phases:[], attributions:[],
  clips:[clip(commonPalm),clip(commonThumb)],
};
function home(configured:boolean) {
  const studies = [elbow, {...elbow,id:'other',label:'팔꿈치 폄'}];
  const catalog = configured ? {studies,url:new URL('https://example.org/catalog.json')} : null;
  vi.mocked(useStudies).mockReturnValue({catalog,error:'',retry:vi.fn()});
  render(<BodyHome configured={configured} enter={vi.fn()}/>);
}

it.each([true,false])('빈 검색에는 탐색 경로만 표시하고 부분 검색으로 운동과 부위를 찾는다 (%s)',configured=>{
  home(configured);
  const search = screen.getByRole('searchbox');
  fireEvent.focus(search);
  const results = within(screen.getByRole('list',{name:'운동 검색 결과'}));
  expect(results.getAllByRole('link')).toHaveLength(2);
  expect(results.getByRole('link',{name:'운동별 보기'})).toHaveAttribute('href','/anatomy/studies?view=exercise');
  expect(results.getByRole('link',{name:'부위별 보기'})).toHaveAttribute('href','/anatomy/studies?view=area');
  fireEvent.change(search,{target:{value:'스쿼'}});
  expect(results.getByRole('link',{name:/스쿼트/})).toHaveAttribute('href','/?motion=squat');
  fireEvent.change(search,{target:{value:'팔꿈치'}});
  expect(results.getByRole('link',{name:/팔꿈치 부위/})).toHaveAttribute('href','/anatomy/studies?view=area&region=elbow');
  expect(results.queryAllByRole('link',{name:/굽힘|폄/})).toHaveLength(configured ? 2 : 0);
});

it('같은 노뼈라도 팔꿈치 쪽을 고를 때만 연결된 팔꿈치 조작을 표시한다',()=>{
  home(true);
  const action = {name:'오른쪽 팔꿈치 움직이기'};
  expect(screen.queryByRole('button',action)).toBeNull();
  fireEvent.click(screen.getByText('팔꿈치 쪽 선택'));
  const panel = within(screen.getByRole('region',{name:'선택한 구조'}));
  expect(panel.getByRole('button',action)).toBeVisible();
  expect(panel.getByRole('link',{name:'더 보기'})).toHaveAttribute('href','/anatomy/studies?view=area&region=elbow');
  fireEvent.click(screen.getByText('손목 쪽 선택'));
  expect(screen.queryByRole('button',action)).toBeNull();
});

it('연결 목록이 없어도 무릎에서 내장 스쿼트를 연다',()=>{
  home(false);
  fireEvent.click(screen.getByText('무릎 선택'));
  expect(screen.getByRole('link',{name:'전신 스쿼트 열기'})).toHaveAttribute('href','/?motion=squat');
});
