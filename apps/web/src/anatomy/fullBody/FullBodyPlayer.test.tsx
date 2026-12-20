import { Suspense, useEffect } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import FullBodyPlayer from './FullBodyPlayer';
import { motionPage } from './motionPage';
import type { MotionDefinition, MotionEntry } from './types';
import type { ComponentProps } from 'react';
import type { AtlasView } from '../AtlasView';
import type { Surface } from '../atlas';

const surface = (id:string,layer:Surface['layer']):Surface=>({
  id,label:layer==='disc'?'척추사이원반 T1':id,en:id,area:'upper-back',side:'',layer,fit:{center:[0,0,0],span:10},
});
const items = [surface('bone','bone'),surface('left','muscle'),surface('right','muscle'),
  surface('other','muscle'),surface('band','band'),surface('disc','disc')];

vi.mock('../AtlasView',()=>({
  AtlasView:({onLoad,onStatus,motion,visible,onSelect,focus}:ComponentProps<typeof AtlasView>)=>{
    useEffect(()=>{onLoad(items);onStatus?.('ready');},[]);
    return <>
      <output data-visible={[...visible].join(',')} data-highlighted={motion?.highlighted?.join(',')}
        data-view={focus.view} data-follow={motion?.follow}>{motion?.phase}</output>
      <button onClick={()=>onLoad(items.filter(item=>item.id!=='other'))}>retry partial</button>
      {items.filter(item=>visible.has(item.id)).map(item=>
        <button key={item.id} onClick={()=>onSelect(item)}>pick {item.id}</button>)}
    </>;
  },
}));

const definition:MotionDefinition = {
  durationMs:1800,initialFocus:()=>({center:[0,850,0],span:1800}),widthRatio:.8,
  info:[],cue:{phase:.3,label:'팔 펴기'},bind:()=>({apply:vi.fn()}),
};
const entry:MotionEntry = {
  id:'test-arm',structures:[],label:'팔 동작',terms:[],areas:['elbow'],load:async()=>({default:definition}),
};

it('고리가 없는 전신 운동도 대표 지점과 재생 막대를 사용하고 운동을 바꾸면 상태가 초기화된다',()=>{
  const view = render(<FullBodyPlayer motion={entry} definition={definition}/>);
  expect(screen.queryByTitle(/자세 조절/)).toBeNull();
  fireEvent.click(screen.getByText('팔 펴기'));
  expect(screen.getByRole('status')).toHaveTextContent('0.3');
  const slider = screen.getByLabelText('팔 동작 재생 위치');
  expect(slider).toHaveValue('300');
  fireEvent.change(slider,{target:{value:780}});
  expect(screen.getByRole('status')).toHaveTextContent('0.78');
  fireEvent.click(screen.getByLabelText('재생 속도 변경'));
  view.rerender(<FullBodyPlayer motion={{...entry,id:'other',label:'다른 동작'}} definition={{...definition,cue:undefined}}/>);
  expect(screen.queryByText('팔 펴기')).toBeNull();
  expect(screen.getByLabelText('다른 동작 재생 위치')).toHaveValue('0');
  expect(screen.getByLabelText('재생 속도 변경')).toHaveTextContent('1×');
});

it('지연 로드가 실패하면 다른 운동으로 바꾸지 않고 다시 시도할 수 있다',async()=>{
  const load = vi.fn().mockRejectedValue(new Error('unavailable'));
  const Page = motionPage({...entry,load});
  expect(load).not.toHaveBeenCalled();
  render(<Suspense fallback={null}><Page/></Suspense>);
  expect(await screen.findByRole('alert')).toHaveTextContent('팔 동작');
  expect(screen.getByRole('button',{name:'다시 시도'})).toBeVisible();
  expect(screen.getByRole('link',{name:'전신 탐색으로'})).toHaveAttribute('href','/');
});

const boneView = {id:'lats',area:'upper-back',terms:['광배근'],label:'광배근과 뼈 보기',muscles:['left','right']} as const;

it('두 근육과 뼈만 남기고 재생 위치와 이전 단독 보기를 복원한다',()=>{
  const {container} = render(<FullBodyPlayer motion={{...entry,boneView}} definition={definition}/>);
  container.querySelector('dialog')!.close = vi.fn();
  const toggle = screen.getByRole('button',{name:boneView.label});
  const frame = screen.getByRole('status');
  fireEvent.click(screen.getByText('팔 펴기'));
  fireEvent.click(screen.getByText('pick other'));
  fireEvent.click(screen.getByText('선택만 보기'));
  fireEvent.click(toggle);
  expect(frame).toHaveTextContent('0.3');
  expect(frame).toHaveAttribute('data-visible','bone,left,right');
  expect(frame).toHaveAttribute('data-highlighted','left,right');
  expect(frame).not.toHaveAttribute('data-follow');
  fireEvent.click(screen.getByText('pick bone'));
  expect(toggle).toHaveAttribute('aria-pressed','true');
  fireEvent.change(screen.getByLabelText('팔 동작 재생 위치'),{target:{value:750}});
  fireEvent.click(toggle);
  expect(frame).toHaveTextContent('0.75');
  expect(frame).toHaveAttribute('data-visible','other');
  expect(frame).toHaveAttribute('data-follow','other');
  expect(frame).not.toHaveAttribute('data-highlighted');
  fireEvent.click(screen.getByText('주변 복원'));
  expect(frame).toHaveAttribute('data-visible','bone,left,right,other,band,disc');
});

it('지정된 근육이 하나라도 없으면 뼈 보기 버튼을 숨긴다',()=>{
  const incomplete = {...boneView,muscles:['left','missing']};
  render(<FullBodyPlayer motion={{...entry,boneView:incomplete}} definition={definition}/>);
  expect(screen.queryByText(boneView.label)).toBeNull();
});

it.each([
  ['?view=lats',true,null],
  ['?view=lats&view=lats',false,null],
  ['?view=unknown',false,null],
  ['?view=lats&structure=bone',false,'bone'],
] as const)('보기 진입 주소 %s를 검증하고 개별 구조를 우선한다',(query,active,follow)=>{
  const original = location.href;
  try {
    history.replaceState(null,'',query);
    render(<FullBodyPlayer motion={{...entry,boneView}} definition={definition}/>);
    const toggle = screen.getByRole('button',{name:boneView.label});
    const frame = screen.getByRole('status');
    expect(toggle).toHaveAttribute('aria-pressed',String(active));
    expect(frame.getAttribute('data-follow')).toBe(follow);
    if (active) {
      expect(frame).toHaveAttribute('data-visible','bone,left,right');
      fireEvent.click(toggle);
      expect(frame).toHaveAttribute('data-visible','bone,left,right,other,band,disc');
    }
  } finally { history.replaceState(null,'',original); }
});

function filterPlayer() {
  const {container} = render(<FullBodyPlayer motion={{...entry,boneView}} definition={definition}/>);
  const dialog = container.querySelector('dialog')!;
  dialog.showModal = ()=>dialog.setAttribute('open','');
  dialog.close = ()=>{
    dialog.removeAttribute('open');
    fireEvent(dialog,new Event('close'));
  };
  const click = (name:string|RegExp)=>fireEvent.click(screen.getByRole('button',{name}));
  const frame = screen.getByRole('status');
  return {click,frame};
}

it('재시도에서 이전 선택이 빠져도 임시 뼈 보기와 복구할 숨김 필터를 구분한다',()=>{
  const {click,frame} = filterPlayer();
  click('표시층');
  click(/구조 필터/);
  fireEvent.click(screen.getByRole('checkbox',{name:'bone'}));
  click('선택 숨기기');
  click('pick other');
  click(boneView.label);
  click('pick bone');
  click('선택만 보기');
  click('retry partial');
  expect(frame).toHaveAttribute('data-visible','bone');
  click(boneView.label);
  expect(frame).toHaveAttribute('data-visible','left,right,band,disc');
  expect(frame).not.toHaveAttribute('data-follow');
});

it('다중 선택은 포함과 제외에 같은 구조 ID를 쓰고 모두 표시하면 원래 범위를 복구한다',()=>{
  const {click,frame} = filterPlayer();
  click('팔 펴기');
  click('표시층');
  click(/구조 필터/);
  fireEvent.click(screen.getByRole('checkbox',{name:'left'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'bone'}));
  click('선택만 보기');
  expect(frame).toHaveAttribute('data-visible','bone,left');
  click(boneView.label);
  expect(frame).toHaveAttribute('data-visible','bone,left,right');
  click('pick bone');
  click('표시층');
  click(/구조 필터/);
  expect(screen.getAllByRole('checkbox',{checked:true})).toEqual([screen.getByRole('checkbox',{name:'bone'})]);
  click('닫기');
  click(boneView.label);
  expect(frame).toHaveAttribute('data-visible','bone,left');
  click('2개만 표시 · 수정');
  click('선택 숨기기');
  expect(frame).toHaveAttribute('data-visible','right,other,band,disc');
  click('pick other');
  click('선택만 보기');
  expect(frame).toHaveAttribute('data-visible','other');
  click('주변 복원');
  expect(frame).toHaveAttribute('data-visible','right,other,band,disc');
  click('선택 해제');
  click('모두 표시');
  expect(frame).toHaveAttribute('data-visible','bone,left,right,other,band,disc');
  expect(frame).toHaveTextContent('0.3');
});

it('풀업에서 직접 고른 자세와 구조는 확대와 시점 변경 중에도 유지된다',()=>{
  const pull:MotionDefinition = {
    ...definition,
    backFocus:view=>({view,center:[0,1400,0],span:1100}),
  };
  const {container}=render(<FullBodyPlayer motion={{...entry,id:'pull-up',label:'풀업'}} definition={pull}/>);
  container.querySelector('dialog')!.close=vi.fn();
  const frame=screen.getByRole('status');
  expect(frame).toHaveAttribute('data-view','bar');
  fireEvent.change(screen.getByRole('slider'),{target:{value:630}});
  fireEvent.click(screen.getByText('pick left'));
  fireEvent.click(screen.getByText('따라가기'));
  fireEvent.click(screen.getByLabelText('확대'));
  expect(frame).toHaveAttribute('data-follow','left');
  expect(frame).toHaveTextContent('0.63');
  fireEvent.click(screen.getByText('등 확대'));
  expect(frame).toHaveAttribute('data-view','back');
  expect(frame).toHaveTextContent('0.63');
  expect(screen.getByText('left')).toBeVisible();
  expect(frame).not.toHaveAttribute('data-follow');
  fireEvent.click(screen.getByText('pick bone'));
  fireEvent.click(screen.getByText('선택만 보기'));
  expect(frame).toHaveAttribute('data-follow','bone');
  fireEvent.click(screen.getByLabelText('재생'));
  expect(frame).toHaveAttribute('data-view','back');
  expect(frame).toHaveAttribute('data-follow','bone');
});
