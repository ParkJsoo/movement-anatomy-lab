import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MotionPlayback } from './MotionPlayback';

const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));
const slider = () => screen.getByRole('slider');
const frames = new Map<number, FrameRequestCallback>();
let id = 0;

function Player({ ready = true }: { ready?: boolean }) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  return <MotionPlayback frame={frame} frameCount={5} fps={10} phase="상승" comparing
    ready={ready} playing={playing} setFrame={setFrame} setPlaying={setPlaying} />;
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { frames.set(++id, fn); return id; });
  vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key));
});

afterEach(() => { cleanup(); frames.clear(); vi.unstubAllGlobals(); });

function tick(now: number) {
  expect(frames.size).toBe(1);
  const next = [...frames.values()][0];
  frames.clear();
  act(() => next(now));
}

it('3D 중단 시 반복도 멈추고 복구 뒤 직접 고른 자세에서 재생한다', () => {
  const { rerender } = render(<Player />);
  click('반복'); click('재생'); tick(0); tick(200);
  rerender(<Player ready={false} />);
  expect(frames.size).toBe(0);
  expect(slider()).toHaveValue('2');
  expect(button('재생')).toBeDisabled();
  click('다음 프레임');
  rerender(<Player />);
  expect(frames.size).toBe(0);
  expect(slider()).toHaveValue('3');
  click('재생'); tick(1000); tick(1100);
  expect(slider()).toHaveValue('4');
});

it('재생 중 배속을 바꿔도 현재 프레임에서 이어지고 끝에서 멈춘다', () => {
  render(<Player />);
  expect(frames.size).toBe(0);
  click('재생'); tick(0); tick(200);
  click('느리게 · 0.5배'); tick(210); tick(310);
  expect(slider()).toHaveValue('2');
  tick(410);
  expect(screen.getByText('상승 · 4 / 5 프레임')).toBeVisible();
  tick(610);
  expect(frames.size).toBe(0);
  click('재생'); tick(710);
  expect(slider()).toHaveValue('0');
});

it('반복은 마지막 프레임을 포함하며 탐색과 동작 줄이기는 재생을 정지한다', () => {
  render(<Player />);
  click('반복');
  expect(button('반복')).toHaveTextContent('✓');
  click('재생'); tick(0); tick(400);
  expect(slider()).toHaveValue('4');
  tick(500);
  expect(slider()).toHaveValue('0');
  fireEvent.change(slider(), { target: { value: '2' } });
  expect(frames.size).toBe(0);
  click('재생'); tick(600); click('동작 줄이기');
  expect(frames.size).toBe(0);
  expect(button('재생')).toBeDisabled();
  click('다음 프레임');
  expect(slider()).toHaveValue('3');
  click('동작 줄이기');
  expect(frames.size).toBe(0);
});

it('시스템의 동작 줄이기 기본값과 직접 해제, 재생 중 화면 이탈을 처리한다', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(<Player />);
  expect(button('재생')).toBeDisabled();
  click('동작 줄이기'); click('재생'); tick(0);
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
  hidden.mockRestore();
  expect(button('재생')).toBeEnabled();
  expect(frames.size).toBe(0);
});
