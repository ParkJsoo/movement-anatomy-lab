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
  expect(list()).toHaveAttribute('href', '/anatomy/studies?view=exercise');
  expect(screen.getByRole('link', { name: /부위별 운동 찾기/ })).toHaveAttribute('href', '/anatomy/studies?view=area');
  expect(screen.getByRole('link',{name:'종아리와 발목 자세히 보기'})).toHaveAttribute('href','/anatomy?area=calf');
  expect(screen.getByRole('link',{name:'부상과 증상'})).toHaveAttribute('href','/anatomy/studies?q=부상');
  cleanup();
  history.replaceState(null,'','/anatomy?area=calf');
  try {
    render(<AnatomyApp/>);
    if (configured) expect(list()).toHaveAttribute('href','/anatomy/studies?view=exercise');
    else expect(list()).toBeNull();
    expect(!!screen.queryByText('운동 장면 미연결')).toBe(!configured);
    expect(screen.getByText(/이 정적 모델의 자세는 바뀌지 않습니다/)).toBeVisible();
  } finally { history.replaceState(null,'','/'); }
});
