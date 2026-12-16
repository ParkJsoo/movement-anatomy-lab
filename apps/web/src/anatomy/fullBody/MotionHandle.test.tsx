import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MotionHandle } from './MotionHandle';
import type { MotionControl } from './types';

function setup(axis:MotionControl['axis']) {
  const control:MotionControl = {
    axis, part:'골반', label:'자세 조절', travel:1,
    drag:(phase,delta)=>phase+delta,
    step:(phase,direction)=>phase+direction/8,
    toggle:phase=>1-phase,
  };
  const handle = {current:null};
  const player = {phase:0.25,playing:true,pause:vi.fn(),seek:vi.fn(),toggle:vi.fn()};
  const undo = vi.fn();
  const view = render(<MotionHandle {...{handle,control,player}} onUndo={undo}/>);
  const button = screen.getByRole('button',{name:'자세 조절'});
  button.dataset.travel = '200';
  button.setPointerCapture = vi.fn();
  button.hasPointerCapture = ()=>true;
  button.releasePointerCapture = vi.fn();
  const pointer = {isPrimary:true,pointerId:1,button:0,clientX:20,clientY:10};
  const press = ()=>fireEvent.pointerDown(button,pointer);
  const move = ()=>fireEvent.pointerMove(button,{...pointer,clientX:120,clientY:60});
  const release = ()=>fireEvent.pointerUp(button,pointer);
  return {button,control,player,undo,view,press,move,release};
}

it.each(['x','y'] as const)('%s축 드래그는 시작 자세와 거리로 계산하고 한 번만 기록한다',axis=>{
  const {button,player,undo,press,move,release} = setup(axis);
  expect(button).toHaveAttribute('data-axis',axis);
  press(); press();
  expect(player.pause).toHaveBeenCalledTimes(1);
  button.dataset.travel = '400';
  move();
  expect(player.seek).toHaveBeenCalledWith(axis==='x'?0.75:0.5);
  fireEvent.keyDown(button,{key:'ArrowDown'});
  fireEvent.click(button,{detail:0});
  expect(player.seek).toHaveBeenCalledTimes(1);
  release(); release();
  fireEvent.lostPointerCapture(button,{pointerId:1});
  fireEvent.click(button,{detail:1});
  expect(undo).toHaveBeenCalledTimes(1);
  expect(undo).toHaveBeenCalledWith(0.25);
  expect(player.seek).toHaveBeenCalledTimes(1);
});

it.each(['x','y'] as const)('%s축 방향키와 키보드 클릭은 중복 기록하지 않는다',axis=>{
  const {button,player,undo} = setup(axis);
  const key = axis==='x'?'ArrowRight':'ArrowDown';
  fireEvent.keyDown(button,{key:axis==='x'?'ArrowUp':'ArrowLeft'});
  fireEvent.keyDown(button,{key});
  fireEvent.keyDown(button,{key,repeat:true});
  expect(undo).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(button,{key:axis==='x'?'ArrowLeft':'ArrowUp'});
  fireEvent.click(button,{detail:0});
  expect(player.seek.mock.calls.flat()).toEqual([0.375,0.375,0.125,0.75]);
});

it.each(['Escape','blur','second','cancel','lost'])('%s 취소는 드래그 직전 자세에 멈춘다',reason=>{
  const {button,player,undo,press,move,release} = setup('y');
  press(); move();
  if (reason==='Escape') fireEvent.keyDown(document,{key:'Escape'});
  if (reason==='blur') fireEvent.blur(window);
  if (reason==='second') fireEvent.pointerDown(document.body,{pointerId:2,isPrimary:false});
  if (reason==='cancel') fireEvent.pointerCancel(button,{pointerId:1});
  if (reason==='lost') fireEvent.lostPointerCapture(button,{pointerId:1});
  move(); release();
  expect(player.seek.mock.calls.flat()).toEqual([0.5,0.25]);
  expect(player.toggle).not.toHaveBeenCalled();
  expect(undo).not.toHaveBeenCalled();
});

it('조작 중 뷰어가 사라지면 마지막 자세를 유지하고 후속 입력을 무시한다',()=>{
  const {view,player,undo,press,move} = setup('x');
  press(); move(); view.unmount();
  fireEvent.keyDown(document,{key:'Escape'});
  fireEvent.blur(window);
  expect(player.seek.mock.calls.flat()).toEqual([0.75]);
  expect(undo).not.toHaveBeenCalled();
});

it('한계 자세에서 같은 방향으로 더 움직여도 되돌리기를 덮어쓰지 않는다',()=>{
  const {button,control,undo,press,move,release} = setup('y');
  control.step = phase=>phase;
  control.drag = phase=>phase+1e-12;
  fireEvent.keyDown(button,{key:'ArrowDown'});
  press(); move(); release();
  expect(undo).not.toHaveBeenCalled();
});
