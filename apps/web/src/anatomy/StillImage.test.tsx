import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { StillImage } from './StillImage';

afterEach(cleanup);

it('다음 그림을 불러오는 동안 이전 그림과 이전 설명을 남기지 않는다', () => {
  const frame = (id: string) => <StillImage src={id + '.jpg'} alt={id} caption={id + ' 안내'} />;
  const view = render(frame('위치'));
  const first = screen.getByAltText('위치');
  fireEvent.load(first);
  expect(first).toBeVisible();
  view.rerender(frame('변화'));
  expect(first).not.toBeInTheDocument();
  expect(screen.queryByText('위치 안내')).toBeNull();
  expect(screen.getByAltText('변화')).not.toBeVisible();
  fireEvent.error(screen.getByAltText('변화'));
  expect(screen.getByText(/다시 시도/)).toBeVisible();
  view.rerender(frame('구조'));
  fireEvent.load(screen.getByAltText('구조'));
  expect(screen.getByText('구조 안내')).toBeVisible();
});
