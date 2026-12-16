import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchExercises } from './motions';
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
afterEach(()=>{cleanup(); vi.unstubAllGlobals();});

describe('부위와 운동 탐색', () => {
  it('운동을 먼저 표시하고 별칭·부위·부상과 빈 결과를 구분한다', () => {
    render(<StudyDirectory studies={[...studies,study('knee-curl','무릎 굽히기',['knee'])]} />);
    const search = screen.getByRole('searchbox');
    const find = (value: string) => fireEvent.change(search, {target:{value}});
    expect(screen.getAllByRole('link')).toHaveLength(4);
    for (const query of ['레그 컬', 'LEG CURL', '무릎']) {
      find(query);
      expect(screen.getByRole('link',{ name:/무릎 굽히기/ })).toHaveAttribute('href','/anatomy/studies?study=knee-curl');
      expect(screen.queryByText('뒤꿈치 들기')).toBeNull();
    }
    expect(screen.getByText('무릎뼈 앞 점액낭염')).toBeInTheDocument();
    find('골반');
    expect(screen.queryByText('뒤꿈치 들기')).toBeNull();
    expect(screen.queryByText('발목 외측 염좌')).toBeNull();
    expect(screen.getByText('큰돌기 점액낭염')).toBeInTheDocument();
    find('하지');
    expect(screen.getByText('뒤꿈치 들기')).toBeInTheDocument();
    find('슬랩');
    expect(screen.getByRole('link')).toHaveAttribute('href','/anatomy/atlas?condition=slap');
    find('테니스 엘보');
    expect(screen.getByRole('link')).toHaveAttribute('href','/anatomy/atlas?condition=tennis');
    find('없는운동');
    expect(screen.getByRole('status')).toHaveTextContent('일치하는 항목이 없습니다');
    find('');
    expect(screen.getAllByRole('link')).toHaveLength(4);
  });
  it('전신 지도 이름과 구용어 검색은 쪽과 판본이 일치하는 운동만 찾는다', () => {
    const rows = ['FJ1478', 'FJ1418', 'FJ1420', 'FJ1478'].map((id, i) => {
      const row = study('example' + i, '연결 운동 ' + i);
      row.clips[0].atlasIndex = { manifestSha256: (i === 3 ? 'b' : 'a').repeat(64), links: { [id]:id } };
      return row;
    });
    render(<StudyDirectory studies={rows} />);
    const find = (value: string) => {
      fireEvent.change(screen.getByRole('searchbox'), {target:{value}});
      return screen.queryAllByRole('link').map(link => link.getAttribute('href'));
    };
    for (const query of ['상완이두근', '오른쪽 위팔두갈래근 긴갈래', 'biceps brachii'])
      expect(find(query)).toEqual(['/anatomy/studies?study=example0']);
    expect(find('왼쪽 상완이두근')).toEqual([]);
    expect(find('대둔근')).toEqual(['/anatomy/studies?study=example1']);
    expect(find('작은볼기근')).toEqual(['/anatomy/studies?study=example2']);
  });
  it('운동 카탈로그를 읽지 못해도 지도와 부상 안내를 찾는다', () => {
    render(<StudyDirectory studies={[]} />);
    expect(screen.getByRole('button', { name: '운동으로 보기' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '상지' }));
    expect(screen.getByRole('link', { name: '팔꿈치 정적 지도' })).toHaveAttribute('href', '/anatomy/atlas?area=elbow');
    expect(screen.getByRole('link', { name: '테니스엘보' })).toHaveAttribute('href', '/anatomy/atlas?condition=tennis');
    expect(screen.queryByRole('link', { name: /운동 장면/ })).toBeNull();
  });
  it('지원되는 부위만 해당 장면을 열고 정적 탐색과 동작을 구분한다', () => {
    render(<StudyDirectory studies={studies} startWithExercises={false} />);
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
    render(<StudyDirectory studies={studies} startWithExercises={false} />);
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

it('운동 이름이나 ID가 같아도 판본이 다르면 부하 비교와 직접 조작을 열지 않는다', () => {
  vi.stubGlobal('fetch', () => new Promise(() => {}));
  const row=study('elbow-flexion','팔꿈치 굽힘',['elbow']);
  render(<StudyDirectory studies={[row]} catalogUrl={new URL('https://example.org/catalog.json')} />);
  expect(screen.queryByRole('link',{name:'팔꿈치 부하 비교'})).toBeNull();
  expect(screen.queryByRole('button',{name:'팔꿈치 직접 움직이기'})).toBeNull();
  expect(screen.getByRole('link',{name:/팔꿈치 굽힘/})).toHaveAttribute('href','/anatomy/studies?study=elbow-flexion');
});

it('한 운동에서 전신 재생과 기존 비교 클립에 각각 접근한다', () => {
  render(<StudyDirectory studies={[study('squat','스쿼트',['knee'])]} />);
  for (const value of ['전신 스퀏','전신 스쾃','전신 Squats','스쿼트']) {
    expect(searchExercises(value,[study('squat','스쿼트')])).toMatchObject([{exact:true,href:'/?motion=squat'}]);
    fireEvent.change(screen.getByRole('searchbox'),{target:{value}});
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  }
  const row = screen.getByRole('listitem');
  expect(within(row).getByRole('link',{name:'전신 스쿼트'})).toHaveAttribute('href','/?motion=squat');
  expect(within(row).getByRole('link',{name:/기준 · 비교/})).toHaveAttribute('href','/anatomy/studies?study=squat');
});
