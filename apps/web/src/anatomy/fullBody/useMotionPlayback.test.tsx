import { StrictMode } from 'react';
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useMotionPlayback } from './useMotionPlayback';

const frames = new Map<number, FrameRequestCallback>();
let id = 0;
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { frames.set(++id, fn); return id; });
  vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key));
});
afterEach(() => {
  cleanup();
  frames.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function tick(now: number) {
  expect(frames.size).toBe(1);
  const next = [...frames.values()][0];
  frames.clear();
  act(() => next(now));
}
const player = (ready = true) => renderHook((value:boolean)=>useMotionPlayback(value,4000), { initialProps: ready, wrapper: StrictMode });

it('첫 준비 뒤 한 루프로 4초마다 반복하고 불규칙한 프레임과 배속 변경을 반영한다', () => {
  const { result, rerender, unmount } = player(false);
  expect(frames.size).toBe(0);
  rerender(true);
  tick(50); tick(225); tick(2050);
  expect(result.current.phase).toBeCloseTo(0.5);
  tick(4450);
  expect(result.current.phase).toBeCloseTo(0.1);
  act(result.current.toggleSpeed);
  expect(result.current.speed).toBe(0.5);
  tick(5250);
  expect(result.current.phase).toBeCloseTo(0.2);
  act(result.current.toggleSpeed);
  tick(6050);
  expect(result.current.phase).toBeCloseTo(0.4);
  unmount();
  expect(frames.size).toBe(0);
});

it('탭과 탐색에서 멈추고 3D 복구 후에도 현재 자세에서 수동으로 재개한다', () => {
  const { result, rerender } = player();
  tick(0); tick(1000);
  act(result.current.pause);
  expect(frames.size).toBe(0);
  act(result.current.toggle);
  tick(8000); tick(9000);
  expect(result.current.phase).toBe(0.5);
  rerender(false);
  act(result.current.toggle);
  rerender(true);
  expect(result.current.playing).toBe(false);
  expect(frames.size).toBe(0);
  act(result.current.toggle);
  tick(11000); tick(12000);
  expect(result.current.phase).toBe(0.75);
  act(() => result.current.seek(1));
  expect(result.current.phase).toBe(1);
  expect(frames.size).toBe(0);
  act(() => result.current.seek(-1));
  expect(result.current.phase).toBe(0);
});

it('동작 줄이기와 숨긴 탭은 자동 재생이나 자동 재개를 하지 않는다', () => {
  const motion = Object.assign(new EventTarget(), { matches: true });
  const reduce = (matches: boolean) => act(() => {
    motion.matches = matches;
    motion.dispatchEvent(new Event('change'));
  });
  vi.stubGlobal('matchMedia', () => motion);
  const { result } = player();
  expect(frames.size).toBe(0);
  reduce(false);
  expect(frames.size).toBe(0);
  act(result.current.toggle);
  tick(0);
  reduce(true);
  expect(frames.size).toBe(0);
  reduce(false);
  act(result.current.toggle);
  tick(100);
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
  act(result.current.toggle);
  hidden.mockReturnValue(false);
  fireEvent(document, new Event('visibilitychange'));
  expect(frames.size).toBe(0);
});

it('준비를 기다리며 고른 자세를 자동 재생으로 덮어쓰지 않는다', () => {
  const { result, rerender } = player(false);
  act(() => result.current.seek(0.5));
  rerender(true);
  expect(result.current.phase).toBe(0.5);
  expect(frames.size).toBe(0);
});

it('운동마다 다른 왕복 시간으로 구간 이동과 반복을 계산한다',()=>{
  const {result} = renderHook(()=>useMotionPlayback(true,1250));
  tick(0);
  tick(250);
  expect(result.current.phase).toBeCloseTo(.2);
  tick(1500);
  expect(result.current.phase).toBeCloseTo(.2);
});
