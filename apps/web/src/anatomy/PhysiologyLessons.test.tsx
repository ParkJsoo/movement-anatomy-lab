import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PhysiologyLessons } from './PhysiologyLessons';
import { LESSONS, PHYSIOLOGY_SOURCES } from './physiology';

afterEach(cleanup);

it.each([
  ['action', [PHYSIOLOGY_SOURCES.tension]],
  ['sarcomere', [PHYSIOLOGY_SOURCES.muscle, PHYSIOLOGY_SOURCES.contraction]],
  ['demand', [PHYSIOLOGY_SOURCES.tension]],
] as const)('생리 설명 %s의 출처를 열 때 운동 탭을 유지한다', (id, urls) => {
  const pause = vi.fn();
  render(<PhysiologyLessons links={[{ id, prompt: '관찰할 점' }]} phase="멈춤" pause={pause} />);
  const dialog = document.querySelector('dialog')!;
  dialog.showModal = () => { dialog.open = true; };
  fireEvent.click(screen.getByRole('button', { name: LESSONS[id] }));
  expect(pause).toHaveBeenCalledOnce();
  const sources = within(dialog).getAllByRole('link', { name: /^출처/ });
  expect(sources.map(link => link.getAttribute('href'))).toEqual(urls);
  for (const link of sources) {
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  }
});
