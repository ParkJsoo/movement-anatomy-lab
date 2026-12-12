import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { relatedTopics, ExerciseTopics } from './ExerciseTopics';
import { directConditionFor } from './conditions';
import type { Study } from './motion';

vi.mock('./AtlasView', () => ({ AtlasView: () => null }));

describe('운동에서 부상과 증상 살펴보기', () => {
  it('표시 부위로 후보를 한정하고 같은 구조가 있는 모형을 먼저 보여 준다', () => {
    expect(relatedTopics({}, 'FJ1405')).toEqual([]);
    expect(relatedTopics({ bodyAreas: ['forearm','wrist-hand'] }, 'FJ1496').map(t => t.id))
      .toEqual(['golf','tennis','carpal','dequervain','olecranon','mallet']);
    expect(relatedTopics({ bodyAreas: ['knee'] }, 'UM_ligament')[0].id).toBe('patellar');
    expect(relatedTopics({ bodyAreas: ['knee','ankle-foot'] }, 'FJ3381')[0].area).toBe('knee');
    expect(relatedTopics({ bodyAreas: ['lower-back'] }, 'FJ1478').map(t => t.id)).toEqual(['disc']);
  });
  it('팔꿈치 굽힘의 오른쪽 위팔두갈래근 긴갈래에만 어깨 부착부 사례를 추가한다', () => {
    const study = { id: 'elbow-flexion', bodyAreas: ['upper-arm', 'elbow', 'forearm'] } as Study;
    const ids = (selected: string | null) => relatedTopics(study, selected).map(item => item.id);
    const regional = ['tennis', 'golf', 'olecranon'];
    expect(ids(null)).toEqual(regional);
    expect(directConditionFor('FJ1478')?.id).toBe('slap');
    expect(ids('FJ1478')).toEqual(['slap', ...regional]);
    for (const id of ['FJ1478M', 'FJ1512', 'FJ3384', 'FJ3368']) {
      expect(directConditionFor(id)).toBeUndefined();
      expect(ids(id)).not.toContain('slap');
    }
    expect(relatedTopics({ ...study, id: 'supine-elbow-extension' }, 'FJ1478').map(t => t.id)).toEqual(regional);
    expect(relatedTopics({ ...study, bodyAreas: ['lower-back'] }, 'FJ1478').map(t => t.id)).toEqual(['disc']);
    expect(relatedTopics({ ...study, bodyAreas: ['elbow', 'shoulder'] }, 'FJ1478')
      .filter(t => t.id === 'slap')).toHaveLength(1);
  });
  it('긴갈래 선택을 해제하면 어깨 손상과 추가 안내가 사라진다', () => {
    const study = { id: 'elbow-flexion', bodyAreas: ['elbow'] } as Study;
    const pause = vi.fn();
    const { rerender } = render(<ExerciseTopics study={study} pause={pause}
      selected={{ id: 'FJ1478', name: '오른쪽 위팔두갈래근 긴갈래' }} />);
    expect(screen.getByRole('button', { name: /SLAP.*오른쪽 위팔두갈래근 긴갈래/ })).toBeVisible();
    expect(screen.getByText(/어깨에 붙는 곳/)).toBeVisible();
    rerender(<ExerciseTopics study={study} pause={pause} />);
    expect(screen.queryByRole('button', { name: /SLAP/ })).toBeNull();
    expect(screen.getByText(/같은 부위의 사례/)).toBeVisible();
    expect(pause).not.toHaveBeenCalled();
  });
  it('정지 요청, 다른 주제의 첫 단계, 닫기와 재열기를 처리한다', () => {
    const study = { bodyAreas: ['shoulder'] } as Study;
    const pause = vi.fn();
    const { container } = render(<ExerciseTopics study={study} pause={pause} selected={{ id:'FJ1478', name:'긴갈래' }} />);
    const modal = container.querySelector('dialog')!;
    modal.showModal = () => { modal.open = true; };
    modal.close = () => { modal.open = false; modal.dispatchEvent(new Event('close')); };
    const open = screen.getByRole('button', { name: /SLAP.*긴갈래/ });
    fireEvent.click(open);
    expect(pause).toHaveBeenCalledOnce();
    const guide = within(screen.getByRole('dialog'));
    fireEvent.click(guide.getByRole('button', { name: '변화 예시' }));
    fireEvent.change(guide.getByRole('combobox'), { target: { value: 'cuff' } });
    expect(guide.getByRole('button', { name: '위치' })).toHaveAttribute('aria-pressed','true');
    fireEvent.click(guide.getByRole('button', { name: '운동으로 돌아가기' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(open);
    expect(guide.getByRole('combobox')).toHaveValue('slap');
  });
});
