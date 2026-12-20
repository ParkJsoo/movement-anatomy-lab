import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
      <button onClick={()=>onSelect({...radius,area:'upper-back',layer:'muscle',label:'큰마름근',id:'FJ1536'})}>등 선택</button>
      <button onClick={()=>onSelect(radius,[-210,1054,77])}>팔꿈치 쪽 선택</button>
      <button onClick={()=>onSelect(radius,[-257,810,127])}>손목 쪽 선택</button>
      <button onClick={()=>onSelect({...radius,area:'knee',label:'무릎뼈',id:'FJ3381'})}>무릎 선택</button>
      <button onClick={()=>onSelect({...radius,area:'lower-back',side:'',label:'허리뼈1',en:'first lumbar vertebra',id:'FJ3157'})}>허리 선택</button>
      <button onClick={()=>onSelect({...radius,area:'chest',layer:'muscle',label:'큰가슴근 빗장부분',id:'FJ1447'})}>가슴 선택</button>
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
function home(configured:boolean, studies:Study[] = [elbow, {...elbow,id:'other',label:'팔꿈치 폄'}]) {
  const catalog = configured ? {studies,url:new URL('https://example.org/catalog.json')} : null;
  vi.mocked(useStudies).mockReturnValue({catalog,error:'',retry:vi.fn()});
  render(<BodyHome configured={configured}/>);
}

it.each([true,false])('빈 검색에는 탐색 경로만 표시하고 부분 검색으로 운동과 부위를 찾는다 (%s)',configured=>{
  home(configured);
  const search = screen.getByRole('searchbox');
  fireEvent.focus(search);
  const results = within(screen.getByRole('list',{name:'운동 검색 결과'}));
  expect(results.getAllByRole('link')).toHaveLength(2);
  expect(results.getByRole('link',{name:'운동으로 보기'})).toHaveAttribute('href','/anatomy/studies?view=exercise');
  expect(results.getByRole('link',{name:'부위로 보기'})).toHaveAttribute('href','/anatomy/studies?view=area');
  fireEvent.change(search,{target:{value:'무릎'}});
  expect(results.getAllByRole('link')[0]).toHaveAttribute('href','/anatomy/studies?view=area&region=knee');
  fireEvent.change(search,{target:{value:'스쿼'}});
  expect(results.getByRole('link',{name:/스쿼트/})).toHaveAttribute('href','/?motion=squat');
  fireEvent.change(search,{target:{value:'데드리'}});
  expect(results.getByRole('link',{name:/데드리프트/})).toHaveAttribute('href','/?motion=deadlift');
  fireEvent.change(search,{target:{value:'벤치프'}});
  expect(results.getByRole('link',{name:/벤치프레스/})).toHaveAttribute('href','/?motion=bench-press');
  fireEvent.change(search,{target:{value:'턱걸이'}});
  expect(results.getByRole('link',{name:'풀업 전신 3D'})).toHaveAttribute('href','/?motion=pull-up');
  fireEvent.change(search,{target:{value:'풀업'}});
  expect(results.getByRole('link',{name:'풀업 전신 3D'})).toHaveAttribute('href','/?motion=pull-up');
  expect(results.getByRole('link',{name:'견갑 풀업 전신 3D'})).toHaveAttribute('href','/?motion=scapular-pull-up');
  fireEvent.change(search,{target:{value:'매달려'}});
  expect(results.getByRole('link',{name:'행잉 니 레이즈 전신 3D'})).toHaveAttribute('href','/?motion=hanging-knee-raise');
  expect(results.getByRole('link',{name:'행잉 레그 레이즈 전신 3D'})).toHaveAttribute('href','/?motion=hanging-leg-raise');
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
  expect(panel.getByRole('link',{name:'전신 벤치프레스 열기'})).toHaveAttribute('href','/?motion=bench-press&structure=FJ3349');
  expect(panel.getByRole('link',{name:'더 보기'})).toHaveAttribute('href','/anatomy/studies?view=area&region=elbow');
  fireEvent.click(screen.getByText('손목 쪽 선택'));
  expect(screen.queryByRole('button',action)).toBeNull();
  expect(panel.queryByRole('link',{name:'전신 벤치프레스 열기'})).toBeNull();
});

it('큰가슴근을 고르면 카탈로그 없이도 해당 구조를 벤치프레스로 전달한다',()=>{
  home(false);
  fireEvent.click(screen.getByText('가슴 선택'));
  expect(screen.getByRole('link',{name:'전신 벤치프레스 열기'})).toHaveAttribute('href','/?motion=bench-press&structure=FJ1447');
});

it('등에서 고른 근육을 카탈로그 없이도 풀업으로 전달한다',()=>{
  home(false);
  fireEvent.click(screen.getByText('등 선택'));
  expect(screen.getByRole('link',{name:'전신 풀업 열기'})).toHaveAttribute('href','/?motion=pull-up&structure=FJ1536');
});

it('연결 목록이 없어도 무릎에서 다른 운동을 찾고 허리에서 데드리프트를 바로 연다',()=>{
  home(false);
  fireEvent.click(screen.getByText('무릎 선택'));
  expect(screen.getByRole('link',{name:'전신 스쿼트 열기'})).toHaveAttribute('href','/?motion=squat&structure=FJ3381');
  expect(screen.queryByRole('link',{name:'스쿼트 비교 열기'})).toBeNull();
  expect(screen.getByRole('link',{name:'더 보기'})).toHaveAttribute('href','/anatomy/studies?view=area&region=knee&structure=FJ3381');
  fireEvent.click(screen.getByText('허리 선택'));
  expect(screen.getByRole('link',{name:'전신 데드리프트 열기'})).toHaveAttribute('href','/?motion=deadlift&structure=FJ3157');
  expect(screen.queryByRole('link',{name:'전신 스쿼트 열기'})).toBeNull();
});

it.each([true,false])('같은 운동의 전신 링크는 구조를, 비교 링크는 검증된 판본까지 전달한다 (부위 정보 %s)',hasArea=>{
  const squat:Study={...elbow,id:'squat',label:'스쿼트',bodyAreas:hasArea ? ['knee'] : undefined,clips:[clip(commonPalm),clip(commonThumb)]};
  const hash=squat.clips[1].manifestSha256;
  squat.clips[1].atlasIndex={manifestSha256:hash,links:{FJ3381:'FJ3381'}};
  home(true,[{...squat,bodyAreas:['knee'],id:'other',label:'무릎 굽히기',clips:elbow.clips},squat]);
  fireEvent.click(screen.getByText('무릎 선택'));
  const panel=within(screen.getByRole('region',{name:'선택한 구조'}));
  expect(panel.getByRole('link',{name:'전신 스쿼트 열기'})).toHaveAttribute('href','/?motion=squat&structure=FJ3381');
  expect(panel.getByRole('link',{name:'스쿼트 비교 열기'})).toHaveAttribute('href',
    '/anatomy/studies?study=squat&structure=FJ3381&variant='+hash);
  expect(panel.getByRole('link',{name:'더 보기'})).toHaveAttribute('href','/anatomy/studies?view=area&region=knee&structure=FJ3381');
});

it('별도 카탈로그 없이 여러 전신 운동이 검색되면 첫 항목에서 선택을 이어간다',async()=>{
  home(false);
  const search = screen.getByRole('searchbox');
  search.focus();
  fireEvent.change(search,{target:{value:'전신'}});
  fireEvent.submit(screen.getByRole('search'));
  await waitFor(()=>expect(screen.getByRole('link',{name:/스쿼트/})).toHaveFocus());
  fireEvent.keyDown(document.activeElement!,{key:'ArrowDown'});
  expect(screen.getByRole('link',{name:/데드리프트/})).toHaveFocus();
  fireEvent.keyDown(document.activeElement!,{key:'ArrowDown'});
  expect(screen.getByRole('link',{name:/벤치프레스/})).toHaveFocus();
});

it.each([true,false])('광배근 이름을 입력하면 두 운동의 뼈 보기로 연결한다 (%s)',configured=>{
  home(configured);
  const search = screen.getByRole('searchbox');
  for (const value of ['광배','광배근','넓은 등근','Latissimus Dorsi','LATS']) {
    fireEvent.change(search,{target:{value}});
    const results = within(screen.getByRole('list',{name:'운동 검색 결과'}));
    expect(results.getAllByRole('link')).toHaveLength(2);
    expect(results.getByRole('link',{name:'풀업 광배근과 뼈 보기'})).toHaveAttribute('href','/?motion=pull-up&view=lats');
    expect(results.getByRole('link',{name:'견갑 풀업 광배근과 뼈 보기'})).toHaveAttribute('href','/?motion=scapular-pull-up&view=lats');
  }
});

it.each([true,false])('부위 운동과 실제 관찰 구조, 미지원 구조를 구분해 제안한다 (%s)',configured=>{
  home(configured);
  const find = (value:string)=>{
    fireEvent.change(screen.getByRole('searchbox'),{target:{value}});
    return within(screen.getByRole('list',{name:'운동 검색 결과'}));
  };
  expect(find('등 운동').getAllByRole('link').map(a=>a.getAttribute('href'))).toEqual(
    ['/?motion=pull-up','/?motion=scapular-pull-up']);
  expect(find('복근').getAllByRole('link').map(a=>a.getAttribute('href'))).toEqual(
    ['/?motion=hanging-knee-raise&observe=FJ1452,FJ1452M','/?motion=hanging-leg-raise&observe=FJ1452,FJ1452M']);
  expect(find('복직근').getByRole('link',{name:'복부 3D로 보기'})).toHaveAttribute('href','/anatomy/studies?view=area&region=abdomen');
  expect(find('회전근개').getAllByRole('link')).toHaveLength(8);
  expect(find('오른쪽 극상근').getByRole('link')).toHaveAttribute('href','/anatomy/studies?view=area&region=shoulder&structure=FJ1506');
});
