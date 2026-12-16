import { Suspense, useEffect } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import FullBodyPlayer from './FullBodyPlayer';
import { motionPage } from './motionPage';
import type { MotionDefinition, MotionEntry } from './types';
import type { MotionFrame } from './stage';

vi.mock('../AtlasView',()=>({
  AtlasView:({onStatus,motion}:{onStatus:(status:string)=>void;motion:MotionFrame})=>{
    useEffect(()=>{onStatus('ready');},[]);
    return <output>{motion.phase}</output>;
  },
}));

const definition:MotionDefinition = {
  durationMs:1800,initialFocus:()=>({center:[0,850,0],span:1800}),widthRatio:.8,
  info:[],cue:{phase:.3,label:'팔 펴기'},bind:()=>({apply:vi.fn()}),
};
const entry:MotionEntry = {
  id:'test-arm',label:'팔 동작',terms:[],areas:['elbow'],load:async()=>({default:definition}),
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
