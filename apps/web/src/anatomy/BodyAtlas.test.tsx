import { useEffect } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Surface } from './atlas';
import BodyAtlas from './BodyAtlas';
import { motions } from './motions';

vi.mock('./useStudies', () => ({ configuredCatalog: false, useStudies: () => ({}) }));
vi.mock('./AtlasView', () => ({
  AtlasView: ({onLoad}: {onLoad:(items:Surface[])=>void}) => {
    useEffect(() => {
      onLoad([{id:'FJ3381M',label:'무릎뼈',en:'left patella',side:'left',area:'knee',
        layer:'bone',fit:{center:[0,0,0],span:50}}]);
    },[onLoad]);
    return null;
  },
}));

it('비교 자료 없이도 부위에 맞는 전신 운동을 열고 구조 선택과 해제를 링크에 반영한다',()=>{
  render(<BodyAtlas/>);
  const all = screen.getByRole('region',{name:'전신 운동'});
  expect(within(all).getAllByRole('link')).toHaveLength(motions.length);
  expect(screen.getByText('비교 장면에는 별도 운동 자료가 필요합니다.')).toBeVisible();

  fireEvent.change(screen.getByLabelText('구조 찾기'),{target:{value:'FJ3381M'}});
  const knee = screen.getByRole('region',{name:'무릎 관련 전신 운동'});
  expect(within(knee).queryByRole('link',{name:'전신 풀업'})).toBeNull();
  const squat = () => screen.getByRole('link',{name:'전신 스쿼트'});
  expect(squat()).toHaveAttribute('href','/?motion=squat&structure=FJ3381M');
  fireEvent.click(screen.getByRole('button',{name:'선택 해제'}));
  expect(squat()).toHaveAttribute('href','/?motion=squat');
  fireEvent.change(screen.getByLabelText('부위'),{target:{value:'head'}});
  expect(screen.queryByRole('link',{name:'전신 스쿼트'})).toBeNull();
});
