import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StudyDirectory } from './StudyDirectory';
import type { BodyAreaId } from './bodyAreas';
import type { Study } from './motion';

function study(id: string, label: string, bodyAreas?: BodyAreaId[]): Study {
  return {
    id, label, bodyAreas, region: '부위 표시', observation: '테스트 조건', attributions: [],
    phases: [{ label: '시작', explanation: '설명' }],
    clips: ['기준', '비교'].map(variant => ({
      identity: { clip: variant, asset: 'surface', explanation: 'notes' }, manifest: variant,
      manifestSha256: 'a'.repeat(64), label: variant, condition: '조건', starts: [0],
    })) as Study['clips'],
  };
}

const studies = [
  study('raise', '뒤꿈치 들기', ['calf', 'ankle-foot']),
  study('curl', '팔꿈치 굽힘', ['elbow']),
  study('old / clip', '이전 카탈로그 운동'),
];
afterEach(cleanup);

describe('부위와 운동 탐색', () => {
  it('운동 카탈로그를 읽지 못해도 지도와 부상 안내를 찾는다', () => {
    render(<StudyDirectory studies={[]} />);
    expect(screen.getByRole('button', { name: '운동으로 보기' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '상지' }));
    expect(screen.getByRole('link', { name: '팔꿈치 정적 지도' })).toHaveAttribute('href', '/anatomy/atlas?area=elbow');
    expect(screen.getByRole('link', { name: '테니스엘보' })).toHaveAttribute('href', '/anatomy/atlas?condition=tennis');
    expect(screen.queryByRole('link', { name: /운동 장면/ })).toBeNull();
  });
  it('지원되는 부위만 해당 장면을 열고 정적 탐색과 동작을 구분한다', () => {
    render(<StudyDirectory studies={studies} />);
    const map = screen.getByRole('group', { name: '전신 부위' });
    expect(within(map).getAllByRole('button')).toHaveLength(4);
    expect(screen.getByRole('region', { name: '상지' })).toHaveTextContent('팔꿈치 굽힘 운동 장면');
    fireEvent.click(within(map).getByRole('button', { name: '머리·목' }));
    expect(screen.getByRole('region', { name: '머리·목' })).toHaveTextContent('연결된 운동 장면 없음');
    expect(screen.getByRole('link', { name: '목 정적 지도' })).toHaveAttribute('href', '/anatomy/atlas?area=neck');
    expect(screen.queryByText('부상과 증상')).toBeNull();
    fireEvent.click(within(map).getByRole('button', { name: '골반·하지' }));
    const lower = screen.getByRole('region', { name: '골반·하지' });
    expect(within(lower).getAllByRole('link', { name: '뒤꿈치 들기 운동 장면' })).toHaveLength(2);
    expect(within(lower).getByRole('link', { name: '오른쪽 발목·발 정적 탐색' }))
      .toHaveAttribute('href', '/anatomy?area=ankle-foot');
    expect(within(lower).queryByRole('link', { name: /팔꿈치/ })).toBeNull();
    expect(screen.getByRole('link', { name: /이전 카탈로그 운동/ })).toBeInTheDocument();
    fireEvent.click(within(map).getByRole('button', { name: '상지' }));
    expect(within(screen.getByRole('region', { name: '상지' })).getByRole('link', { name: '팔꿈치 굽힘 운동 장면' }))
      .toHaveAttribute('href', '/anatomy/studies?study=curl');
  });

  it('운동이 없는 부위도 해당 부상의 3D 안내를 따로 열 수 있다', () => {
    render(<StudyDirectory studies={studies} />);
    for (const [name, id] of [['SLAP 손상', 'slap'], ['테니스엘보', 'tennis'], ['골프엘보', 'golf'], ['손목터널증후군', 'carpal']]) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', '/anatomy/atlas?condition=' + id);
    }
    expect(screen.getByRole('link', { name: '어깨·견갑대 정적 지도' }))
      .toHaveAttribute('href', '/anatomy/atlas?area=shoulder');
    fireEvent.click(screen.getByRole('button', { name: '운동으로 보기' }));
    expect(screen.queryByRole('link', { name: 'SLAP 손상' })).toBeNull();
  });

  it('운동 보기에서 전신 부위 선택 없이 기존 카탈로그의 운동도 찾는다', () => {
    render(<StudyDirectory studies={studies} startWithExercises />);
    expect(screen.queryByRole('group', { name: '전신 부위' })).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(3);
    expect(screen.getByRole('link', { name: /이전 카탈로그 운동/ }))
      .toHaveAttribute('href', '/anatomy/studies?study=old%20%2F%20clip');
    fireEvent.click(screen.getByRole('button', { name: '부위로 보기' }));
    expect(screen.getByRole('group', { name: '전신 부위' })).toBeInTheDocument();
  });

  it('부위 분류가 없는 카탈로그는 운동 목록을 바로 연다', () => {
    render(<StudyDirectory studies={[studies[2]]} />);
    expect(screen.getByRole('button', { name: '운동으로 보기' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link', { name: /이전 카탈로그 운동/ })).toBeInTheDocument();
  });
});
