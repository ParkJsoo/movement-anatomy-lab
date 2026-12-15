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

it('다른 단계의 생리 설명은 멈춘 장면과 설명 기준을 구분하고 해당 조건의 부하만 보여 준다', () => {
  const pause = vi.fn();
  const links = [{ id: 'demand' as const, prompt: '상단에서의 부하' }];
  const props = { phase: '비교 · 굽힘', pause, links: [], otherPhases: [
    { label: '상단', links, demand: [{ label: '빈손', text: '상단 조건' }] },
    { label: '종료', links: [{ ...links[0], prompt: '마지막 자세' }], demand: [] },
  ] };
  const { rerender } = render(<PhysiologyLessons {...props} />);
  expect(screen.queryByText('이 단계에서 살펴볼 생리')).toBeNull();
  const dialog = document.querySelector('dialog')!;
  dialog.showModal = () => { dialog.open = true; };
  fireEvent.click(screen.getByText('다른 단계의 생리 설명'));
  fireEvent.click(screen.getByRole('button', { name: '상단 · 같은 자세, 다른 힘 요구' }));
  expect(pause).toHaveBeenCalled();
  expect(dialog).toHaveTextContent('멈춘 장면 · 비교 · 굽힘');
  expect(dialog).toHaveTextContent('설명 기준 · 상단 단계');
  expect(dialog).toHaveTextContent('상단 조건');
  expect(dialog).toHaveTextContent('상단에서의 부하');
  expect(dialog).not.toHaveTextContent('마지막 자세');
  dialog.open = false;
  fireEvent(dialog, new Event('close'));
  fireEvent.click(screen.getByRole('button', { name: '종료 · 같은 자세, 다른 힘 요구' }));
  expect(dialog).toHaveTextContent('마지막 자세');
  expect(dialog).not.toHaveTextContent('상단 조건');
  dialog.open = false;
  fireEvent(dialog, new Event('close'));
  rerender(<PhysiologyLessons {...props} links={links} />);
  expect(screen.getByText('이 단계에서 살펴볼 생리')).toBeVisible();
  expect(screen.queryByText('다른 단계의 생리 설명')).toBeNull();
  rerender(<PhysiologyLessons {...props} otherPhases={[]} />);
  expect(screen.queryByText('다른 단계의 생리 설명')).toBeNull();
  expect(screen.queryByText('이 단계에서 살펴볼 생리')).toBeNull();
});
