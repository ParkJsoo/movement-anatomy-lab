import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import AnatomyApp from './AnatomyApp';

vi.mock('./AtlasView',()=>({AtlasView:()=>null}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it.each([false, true])('운동 목록 설정에 맞춰 시작 화면과 정적 장면의 재생 경로를 표시한다 (%s)', configured => {
  vi.stubEnv('VITE_ANATOMY_STUDIES_URL', configured ? '/catalog.json' : '');
  vi.stubGlobal('fetch', () => new Promise(() => {}));
  render(<AnatomyApp />);
  document.querySelector<HTMLDialogElement>(".body-sheet")!.showModal = function(){this.open=true;};
  fireEvent.click(screen.getByRole('button',{name:'더 보기'}));
  const list = () => screen.queryByRole('link', { name: /^운동 목록 열기|^운동 찾기$/ });
  if (configured) {
    expect(list()).toHaveAttribute('href', '/anatomy/studies?view=exercise');
    expect(screen.getByRole('link', { name: /부위별 운동 찾기/ })).toHaveAttribute('href', '/anatomy/studies?view=area');
    fireEvent.click(screen.getByRole('button', { name: /골반·하지/ }));
    expect(list()).toHaveAttribute('href', '/anatomy/studies?view=exercise');
    expect(screen.queryByText('운동 장면 미연결')).toBeNull();
  } else {
    expect(list()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /서서 뒤꿈치 들기/ }));
    expect(list()).toBeNull();
    expect(screen.getByText('운동 장면 미연결')).toBeVisible();
  }
  expect(screen.getByText(/이 정적 모델의 자세는 바뀌지 않습니다/)).toBeVisible();
});
