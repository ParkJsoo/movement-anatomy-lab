import { readFileSync } from 'node:fs';
import { useEffect, type ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { areas, displayName, type Surface } from './atlas';
import { findSurfaces, indexSurfaces } from './atlasSearch';
import BodyAtlas from './BodyAtlas';
import type { AtlasView } from './AtlasView';

const nodes = ['body.glb','body-extra.glb'].flatMap(file => {
  const data = readFileSync('public/anatomy/' + file);
  return JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12))).nodes;
});
const items: Surface[] = nodes.map(({name, extras}: {name:string; extras:Surface}) =>
  ({...extras, id:name, fit:{center:[0,0,0], span:50}}));
const index = indexSurfaces(items);
const search = (query: string) => findSurfaces(index, query).map(row => row.item.id);

vi.mock('./useStudies', () => ({ configuredCatalog: false, useStudies: () => ({}) }));
vi.mock('./AtlasView', () => ({
  AtlasView: ({ onLoad, onSelect, selected, visible, focus }: ComponentProps<typeof AtlasView>) => {
    useEffect(() => { onLoad(items); }, [onLoad]);
    return <button data-testid="view" data-selected={selected} data-visible={visible.size} data-span={focus.span}
      onClick={() => onSelect(items.find(item => item.id === 'FJ1437')!)}>모형 가자미근</button>;
  },
}));
afterEach(cleanup);

describe('전신 구조 검색', () => {
  it('실제 전신 지도에서 모든 표면의 한영 이름과 대표 부위를 찾는다', () => {
    for (const item of items) {
      expect(search(displayName(item))).toContain(item.id);
      expect(search(item.en)).toContain(item.id);
    }
    for (const area of areas) {
      const matches = search(area.label);
      expect(matches).toEqual(expect.arrayContaining(items.filter(s => s.area === area.id).map(s => s.id)));
    }
  });

  it('좌우, 갈래, 구용어와 척추 번호를 구분한다', () => {
    expect(search('대둔근')).toEqual(['FJ1418','FJ1418M']);
    expect(search('오른쪽 중둔근')).toEqual(['FJ1419']);
    expect(search('중간광근')).toHaveLength(2);
    expect(search('L4-L5')).toEqual(['FJ3216']);
    expect(search('왼쪽대둔근')).toEqual(['FJ1418M']);
    expect(search('RIGHT   gluteus Maximus')).toEqual(['FJ1418']);
    expect(search('오른쪽 상완이두근 장두')).toEqual(['FJ1478']);
    expect(search('우측 비복근 내측두')).toEqual(['FJ1397']);
    expect(search('우측 Achilles tendon')).toEqual(['FJ1405']);
    expect(search('골반 왼쪽 대둔근')).toEqual(['FJ1418M']);
    expect(search('T1')).toEqual(['FJ3158']);
    expect(search('흉추 10')).toEqual(['FJ3154']);
    expect(search('왼쪽종골')[0]).toBe('FJ3256');
    expect(search('오른쪽 종골')[0]).toBe('FJ3360');
    expect(search('왼쪽거골')).toEqual(['FJ3280']);
    expect(search('왼쪽 갈비뼈 1')).toEqual(['FJ3228']);
    expect(search('오른쪽 늑골1')).toEqual(['FJ3334']);
    expect(search('요추5')).toEqual(['FJ3168']);
    expect(search('  ')).toEqual([]);
  });

  it('한글 입력 중 확정을 건너뛰고 화살표와 Enter로 선택해 확대·격리·해제한다', () => {
    render(<BodyAtlas />);
    const input = screen.getByRole('combobox', {name:'전신 구조 검색'});
    const view = screen.getByTestId('view');
    fireEvent.change(input, {target:{value:'대둔근'}});
    fireEvent.keyDown(input, {key:'Enter', isComposing:true});
    expect(screen.getByRole('listbox')).toBeVisible();
    fireEvent.keyDown(input, {key:'ArrowDown'});
    fireEvent.keyDown(input, {key:'Enter'});
    expect(view).toHaveAttribute('data-selected', 'FJ1418M');
    expect(screen.getByLabelText('부위')).toHaveValue('hip');
    expect(screen.getByText('left gluteus maximus')).toBeVisible();
    expect(input).toHaveValue('');
    fireEvent.click(screen.getByText('선택 구조 확대'));
    expect(view).toHaveAttribute('data-span', '50');
    fireEvent.click(screen.getByText('선택만 보기'));
    expect(view).toHaveAttribute('data-visible','1');
    fireEvent.click(screen.getByText('선택 해제'));
    expect(view).toHaveAttribute('data-visible', String(items.length));
    expect(view).not.toHaveAttribute('data-selected');
    expect(view).not.toHaveAttribute('data-span', '50');
  });

  it('모형에서 선택한 뒤 다른 부위를 검색하고 꺼진 층을 복원한다', () => {
    render(<BodyAtlas />);
    const view = screen.getByTestId('view');
    const input = screen.getByRole('combobox', {name:'전신 구조 검색'});
    fireEvent.click(view);
    expect(screen.getByLabelText('구조 찾기')).toHaveValue('FJ1437');
    fireEvent.click(screen.getByLabelText('근육'));
    expect(view).not.toHaveAttribute('data-selected');
    fireEvent.change(input, {target:{value:'없는 구조'}});
    expect(screen.getByText(/일치하는 구조가 없습니다/)).toBeVisible();
    fireEvent.keyDown(input, {key:'Escape'});
    expect(input).toHaveAttribute('aria-expanded','false');
    fireEvent.change(input, {target:{value:'극상근'}});
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option',{name:/오른쪽/}));
    expect(view).toHaveAttribute('data-selected','FJ1506');
    expect(screen.getByLabelText('근육')).toBeChecked();
    fireEvent.click(screen.getByText('전체 복원'));
    expect(screen.getByLabelText('부위')).toHaveValue('all');
    expect(view).not.toHaveAttribute('data-selected');
  });
});

it('좌우 구조가 동시에 지정된 주소에서 첫 번째 구조를 임의로 고르지 않는다', () => {
  history.replaceState(null, '', '/anatomy/atlas?structure=FJ1418&structure=FJ1418M');
  try {
    render(<BodyAtlas />);
    expect(screen.getByRole('alert')).toHaveTextContent('해당 구조를 찾지 못했습니다');
    expect(screen.getByTestId('view')).not.toHaveAttribute('data-selected');
  } finally {
    history.replaceState(null, '', '/');
  }
});
