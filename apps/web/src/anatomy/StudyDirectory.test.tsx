import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { conditions } from './conditions';
import { motions, searchExercises } from './motions';
import { exerciseList } from './exerciseGroups';
import { StudyDirectory } from './StudyDirectory';
import type { BodyAreaId } from './bodyAreas';
import type { Study } from './motion';

vi.mock('./AtlasView',()=>({AtlasView:()=>null}));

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
    expect(screen.getAllByRole('listitem')).toHaveLength(studies.length+1+motions.length);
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
    expect(screen.getByRole('link',{name:'SLAP 손상'})).toHaveAttribute('href','/anatomy/atlas?condition=slap');
    find('테니스 엘보');
    expect(screen.getByRole('link',{name:'테니스엘보'})).toHaveAttribute('href','/anatomy/atlas?condition=tennis');
    find('없는운동');
    expect(screen.getByRole('status')).toHaveTextContent('일치하는 항목이 없습니다');
    find('');
    expect(screen.getAllByRole('listitem')).toHaveLength(studies.length+1+motions.length);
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
      return screen.queryAllByRole('link',{name:/연결 운동/}).map(link => link.getAttribute('href'));
    };
    for (const query of ['상완이두근', '오른쪽 위팔두갈래근 긴갈래', 'biceps brachii'])
      expect(find(query)).toEqual(['/anatomy/studies?study=example0']);
    expect(find('왼쪽 상완이두근')).toEqual([]);
    expect(find('대둔근')).toEqual(['/anatomy/studies?study=example1']);
    expect(find('작은볼기근')).toEqual(['/anatomy/studies?study=example2']);
  });
  it('운동 카탈로그를 읽지 못해도 내장 운동과 부위별 지도, 부상 안내를 찾는다', () => {
    render(<StudyDirectory studies={[]} />);
    expect(screen.getByRole('link',{name:'전신 스쿼트'})).toHaveAttribute('href','/?motion=squat');
    expect(screen.getByRole('link',{name:'전신 데드리프트'})).toHaveAttribute('href','/?motion=deadlift');
    expect(screen.getByRole('link',{name:'전신 벤치프레스'})).toHaveAttribute('href','/?motion=bench-press');
    expect(screen.getByRole('link',{name:'전신 풀업'})).toHaveAttribute('href','/?motion=pull-up');
    expect(screen.getByRole('link',{name:'전신 견갑 풀업'})).toHaveAttribute('href','/?motion=scapular-pull-up');
    fireEvent.click(screen.getByRole('button',{name:'부위로 보기'}));
    fireEvent.click(screen.getByRole('button',{name:'팔꿈치'}));
    expect(screen.getByRole('link',{name:'상세 지도'})).toHaveAttribute('href','/anatomy/atlas?area=elbow');
    expect(screen.getByRole('link',{name:'테니스엘보'})).toHaveAttribute('href','/anatomy/atlas?condition=tennis');
    expect(screen.queryByRole('link',{name:'전신 스쿼트'})).toBeNull();
  });
  it('16개 부위에서 해당 지도, 정적 탐색과 운동만 연결한다',()=>{
    render(<StudyDirectory studies={studies} startWithExercises={false}/>);
    const map=within(screen.getByRole('navigation',{name:'전신 부위'}));
    expect(map.getAllByRole('button')).toHaveLength(16);
    fireEvent.click(map.getByRole('button',{name:'목'}));
    expect(screen.getByRole('region',{name:'관련 운동'})).toHaveTextContent('연결된 운동은 아직 없어요');
    expect(screen.getByRole('link',{name:'상세 지도'})).toHaveAttribute('href','/anatomy/atlas?area=neck');
    expect(screen.queryByText('부상과 증상')).toBeNull();
    for (const name of ['종아리','발목·발']) {
      fireEvent.click(map.getByRole('button',{name}));
      expect(screen.getByRole('link',{name:/뒤꿈치 들기/})).toHaveAttribute('href','/anatomy/studies?study=raise');
    }
    expect(screen.getByRole('link',{name:'오른쪽 발목·발 정적 탐색'})).toHaveAttribute('href','/anatomy?area=ankle-foot');
    expect(screen.queryByRole('link',{name:/팔꿈치/})).toBeNull();
    fireEvent.click(map.getByRole('button',{name:'팔꿈치'}));
    expect(screen.getByRole('link',{name:/팔꿈치 굽힘/})).toHaveAttribute('href','/anatomy/studies?study=curl');
  });
  it('검색은 탭을 오가도 유지하고 관련 부위와 부상만 표시한다',()=>{
    render(<StudyDirectory studies={studies} startWithExercises={false}/>);
    const search=screen.getByRole('searchbox');
    for(const [value,name,id] of [['어깨','SLAP 손상','slap'],['팔꿈치','테니스엘보','tennis'],
      ['골프엘보','골프엘보','golf'],['손목','손목터널증후군','carpal']]) {
      fireEvent.change(search,{target:{value}});
      expect(screen.getByRole('link',{name})).toHaveAttribute('href','/anatomy/atlas?condition='+id);
    }
    fireEvent.change(search,{target:{value:'스쿼트'}});
    expect(screen.getByRole('button',{name:'무릎'})).toBeVisible();
    expect(screen.queryByRole('button',{name:'목'})).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'운동으로 보기'}));
    expect(search).toHaveValue('스쿼트');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    fireEvent.change(search,{target:{value:'없는검색어'}});
    fireEvent.click(screen.getByRole('button',{name:'검색 초기화'}));
    expect(search).toHaveValue('');
  });
  it('전신 3D 필터는 비교 링크를 보존하고 탭을 오가도 유지되며 새 검색에서 해제된다',()=>{
    render(<StudyDirectory studies={[...studies,study('squat','스쿼트',['knee'])]}/>);
    const onlyFull = ()=>screen.getByRole('button',{name:/^전신 3D/});
    expect(onlyFull()).toHaveTextContent(String(motions.length));
    fireEvent.click(onlyFull());
    expect(screen.getAllByRole('listitem')).toHaveLength(motions.length);
    expect(screen.getByRole('link',{name:/기준 · 비교 비교/})).toHaveAttribute('href','/anatomy/studies?study=squat');
    fireEvent.click(screen.getByRole('button',{name:'부위로 보기'}));
    fireEvent.click(screen.getByRole('button',{name:'운동으로 보기'}));
    const filter = screen.getByRole('combobox',{name:'운동 분류 선택'});
    expect(filter).toHaveValue('전신 3D');
    fireEvent.change(filter,{target:{value:''}});
    expect(screen.getAllByRole('listitem')).toHaveLength(motions.length+studies.length);
    fireEvent.change(filter,{target:{value:'전신 3D'}});
    expect(onlyFull()).toHaveAttribute('aria-pressed','true');
    fireEvent.change(screen.getByRole('searchbox'),{target:{value:'뒤꿈치 들기'}});
    expect(screen.getByRole('link',{name:/뒤꿈치 들기/})).toBeVisible();
    expect(screen.queryByRole('button',{name:/^전신 3D/})).toBeNull();
  });
  it('내장 운동만 있을 때 중복 필터를 숨기고 두 탐색 방식 모두 부상 전체를 찾는다',()=>{
    render(<StudyDirectory studies={[]}/>);
    expect(screen.queryByRole('button',{name:/^전신 3D/})).toBeNull();
    const search = screen.getByRole('searchbox');
    for (const term of ['부상','증상','부상과 증상']) {
      fireEvent.change(search,{target:{value:term}});
      expect(screen.getAllByRole('link').filter(a=>a.getAttribute('href')?.includes('?condition='))).toHaveLength(conditions.length);
    }
    fireEvent.click(screen.getByRole('button',{name:'부위로 보기'}));
    expect(within(screen.getByRole('region',{name:'무릎'})).getByRole('link',{name:'반월상연골 손상'})).toBeVisible();
    expect(within(screen.getByRole('region',{name:'팔꿈치'})).getByRole('link',{name:'테니스엘보'})).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'검색 지우기'}));
    expect(screen.getByRole('navigation',{name:'전신 부위'})).toBeVisible();
  });
  it('분류에 한 번만 표시하고 부위 미지정 운동도 기타에서 찾는다',()=>{
    render(<StudyDirectory studies={studies}/>);
    expect(screen.getAllByRole('listitem')).toHaveLength(studies.length+motions.length);
    fireEvent.click(screen.getByRole('button',{name:/기타/}));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('link',{name:/이전 카탈로그 운동/})).toHaveAttribute('href','/anatomy/studies?study=old%20%2F%20clip');
    fireEvent.click(screen.getByRole('button',{name:/전체/}));
    expect(screen.getAllByRole('listitem')).toHaveLength(studies.length+motions.length);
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

it.each([
  {id:'squat',label:'스쿼트',terms:['전신 스퀏','전신 스쾃','전신 Squats','스쿼트']},
  {id:'deadlift',label:'데드리프트',terms:['전신 데드리프트','컨벤셔널 데드리프트','양손 바벨 데드리프트','데드 리프트','DEAD LIFT','conventional barbell deadlift']},
  {id:'hanging-knee-raise',label:'행잉 니 레이즈',terms:['매달려 무릎 올리기','행잉니레이즈','HANGING KNEE RAISE','철봉 무릎 올리기']},
  {id:'hanging-leg-raise',label:'행잉 레그 레이즈',terms:['매달려 다리 올리기','행잉레그레이즈','hanging leg raise','행잉 레그 리프트']},
  {id:'scapular-pull-up',label:'견갑 풀업',terms:['견갑풀업','견갑 턱걸이','전신 스캐풀라 풀업','scapular pull-up','scap pullup']},
  {id:'pull-up',label:'풀업',terms:['턱걸이','전신 오버핸드 풀업','PULL UP','pullups','pronated pull-up']},
  {id:'bench-press',label:'벤치프레스',terms:['벤치 프레스','전신 벤치프레스','플랫 바벨 벤치프레스','벤프','BENCH PRESS','flat barbell bench press']},
])('$label 한 항목에서 전신 재생과 기존 비교 클립에 각각 접근한다', ({id,label,terms}) => {
  const catalog = [study(id,label)];
  render(<StudyDirectory studies={catalog} />);
  for (const value of terms) {
    expect(searchExercises(value,catalog).filter(row=>row.exact)).toMatchObject([{href:'/?motion='+id}]);
    fireEvent.change(screen.getByRole('searchbox'),{target:{value}});
    // Variations can share a term, but each ID still has one row.
    const entry = screen.getByRole('link',{name:'전신 '+label});
    expect(entry).toHaveAttribute('href','/?motion='+id);
    const row = within(entry.closest('li')!);
    expect(row.getByText('전신 3D')).toBeVisible();
    expect(row.getByRole('link',{name:/기준 · 비교/})).toHaveAttribute('href','/anatomy/studies?study='+id);
  }
});

it.each([
  {id:'bench-press',label:'벤치프레스',regions:['가슴·흉곽','어깨·견갑대','위팔','팔꿈치'],muscle:'오른쪽 큰가슴근 빗장부분',structure:'FJ1447'},
  {id:'hanging-knee-raise',label:'행잉 니 레이즈',regions:['골반·고관절','허벅지','무릎','복부'],muscle:'오른쪽 배바깥빗근',structure:'FJ1452'},
  {id:'hanging-leg-raise',label:'행잉 레그 레이즈',regions:['골반·고관절','허벅지','복부'],muscle:'오른쪽 배바깥빗근',structure:'FJ1452'},
  {id:'scapular-pull-up',label:'견갑 풀업',regions:['등·흉추','어깨·견갑대'],muscle:'오른쪽 큰마름근',structure:'FJ1536'},
  {id:'pull-up',label:'풀업',regions:['등·흉추','어깨·견갑대','위팔','팔꿈치','아래팔'],muscle:'오른쪽 큰마름근',structure:'FJ1536'},
])('$label 관련 부위에서 운동을 열고 선택한 근육을 이어받는다',({id,label,regions,muscle,structure})=>{
  render(<StudyDirectory studies={[]} startWithExercises={false}/>);
  const map = within(screen.getByRole('navigation',{name:'전신 부위'}));
  const link = {name:'전신 '+label,exact:true};
  for (const name of regions) {
    fireEvent.click(map.getByRole('button',{name}));
    expect(screen.getByRole('link',link)).toHaveAttribute('href','/?motion='+id);
  }
  fireEvent.click(map.getByRole('button',{name:'목'}));
  expect(screen.queryByRole('link',link)).toBeNull();
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:muscle}});
  expect(screen.getByRole('link',link)).toHaveAttribute('href','/?motion='+id+'&structure='+structure);
});

it('같은 부위의 다른 전신 운동은 개별 항목으로 두고 카탈로그는 ID별로 결합한다',()=>{
  const load=vi.fn();
  const second={...motions[0],id:'second',label:'다른 운동',Icon:undefined,load};
  const catalog=study('second','다른 운동의 비교',['calf']);
  const rows=exerciseList([catalog],[motions[0],second]);
  expect(rows).toHaveLength(2);
  expect(rows[1].study).toBe(catalog);
  expect(rows[1].full).toBe(second);
  expect(rows[1].areas).toContain('calf');
  expect(rows[1].areas).toContain('knee');
  expect(load).not.toHaveBeenCalled();
  expect(exerciseList([catalog],[])[0].full).toBeUndefined();
});

it('탐색에서 패널에 고른 구조와 비교 판본을 각 링크에 전달한다',()=>{
  const squat=study('squat','스쿼트',['knee']);
  squat.clips[0].atlasIndex={manifestSha256:'a'.repeat(64),links:{FJ3381:'FJ3381'}};
  render(<StudyDirectory studies={[squat]} startWithExercises={false}/>);
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'오른쪽 무릎뼈'}});
  expect(screen.getByRole('link',{name:'전신 스쿼트'})).toHaveAttribute('href','/?motion=squat&structure=FJ3381');
  expect(screen.getByRole('link',{name:'전신 데드리프트'})).toHaveAttribute('href','/?motion=deadlift&structure=FJ3381');
  expect(screen.getByRole('link',{name:/기준 · 비교/})).toHaveAttribute('href',
    '/anatomy/studies?study=squat&structure=FJ3381&variant='+'a'.repeat(64));
});

it('연결된 운동과 부위별 3D를 모두 열 수 있다',()=>{
  render(<StudyDirectory studies={[]}/>);
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'가쪽넓은근'}});
  expect(screen.getByRole('link',{name:/전신 스쿼트 가쪽넓은근/})).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'허벅지 3D로 보기'}));
  expect(screen.getByRole('region',{name:'허벅지 3D'})).toBeVisible();
  expect(screen.getByRole('link',{name:'전신 스쿼트'})).toBeVisible();
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'손목 직접 움직이기'}});
  expect(screen.getByRole('region',{name:'손목·손 3D'})).toBeVisible();
});

it.each([
  ['FJ3381','&structure=FJ3381'],['FJ3157',''],['unknown',''],['FJ3381&structure=FJ3381',''],
])('홈에서 선택한 부위에 속하는 구조만 관련 전신 운동에 전달한다 (%s)',(id,suffix)=>{
  const previous = location.href;
  try {
    history.replaceState(null,'','/anatomy/studies?view=area&region=knee&structure='+id);
    render(<StudyDirectory studies={[]} startWithExercises={false}/>);
    expect(screen.getByRole('link',{name:'전신 데드리프트'})).toHaveAttribute('href','/?motion=deadlift'+suffix);
    expect(screen.getByRole('link',{name:'전신 스쿼트'})).toHaveAttribute('href','/?motion=squat'+suffix);
    expect(screen.getByRole('link',{name:'전신 행잉 니 레이즈'})).toHaveAttribute('href','/?motion=hanging-knee-raise'+suffix);
    expect(screen.queryByRole('link',{name:'전신 행잉 레그 레이즈'})).toBeNull();
  } finally {
    history.replaceState(null,'',previous);
  }
});

it.each([true,false])('운동 장면 전용 근육을 검색해도 전신 지도에 없는 구조를 열지 않는다 (%s)',startWithExercises=>{
  render(<StudyDirectory studies={[study('pull-up','풀업')]} startWithExercises={startWithExercises}/>);
  const input = screen.getByRole('searchbox');
  for (const value of ['광배근','넓은등근']) {
    fireEvent.change(input,{target:{value}});
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link',{name:'전신 풀업 광배근과 뼈 보기'})).toHaveAttribute('href','/?motion=pull-up&view=lats');
    expect(screen.getByRole('link',{name:'전신 견갑 풀업 광배근과 뼈 보기'})).toHaveAttribute('href','/?motion=scapular-pull-up&view=lats');
    expect(screen.getByRole('link',{name:/기준 · 비교/})).toHaveAttribute('href','/anatomy/studies?study=pull-up');
    expect(screen.queryByRole('combobox',{name:'구조 선택'})).toBeNull();
  }
  fireEvent.click(screen.getByRole('button',{name:'검색 지우기'}));
  expect(screen.queryByText('광배근과 뼈 보기')).toBeNull();
});

it('종아리 검색에서 부상 안내와 함께 부위 지도를 열 수 있다',()=>{
  render(<StudyDirectory studies={[]}/>);
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'종아리'}});
  expect(screen.getByRole('link',{name:'발목 외측 염좌'})).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'종아리 3D로 보기'}));
  expect(screen.getByRole('link',{name:'오른쪽 종아리 정적 탐색'})).toBeVisible();
});

it('운동 요청은 부상과 분리하고 부위 검색은 정확한 부위로 돌려보낸다',()=>{
  render(<StudyDirectory studies={[]}/>);
  const find = (value:string)=>fireEvent.change(screen.getByRole('searchbox'),{target:{value}});
  find('등');
  expect(screen.queryByText('망치수지')).toBeNull();
  find('종아리 운동');
  expect(screen.getByRole('link',{name:'전신 스쿼트'})).toBeVisible();
  expect(screen.queryByText('부상과 증상')).toBeNull();
  find('복근');
  expect(screen.getAllByRole('link',{name:/배바깥빗근/})).toHaveLength(2);
  expect(screen.queryByText('스쿼트')).toBeNull();
  find('복직근');
  expect(screen.getByRole('status')).toHaveTextContent('전신 모델에는 배곧은근(복직근)이 없어요.');
  fireEvent.click(screen.getByRole('button',{name:'복부 3D로 보기'}));
  expect(screen.getByRole('region',{name:'복부 3D'})).toBeVisible();
});

it('부위 ID가 없는 카탈로그는 부위 이름 단위로만 연결하고 명시한 ID를 우선한다',()=>{
  const legacy = {...study('legacy','이전 굽힘'),region:'아래팔 · 손목 · 손'};
  const explicit = {...study('explicit','다른 굽힘',['elbow']),region:legacy.region};
  render(<StudyDirectory studies={[legacy,explicit]}/>);
  const find = (value:string)=>fireEvent.change(screen.getByRole('searchbox'),{target:{value}});
  find('목');
  expect(screen.queryByText('이전 굽힘')).toBeNull();
  find('오른쪽 손목');
  expect(screen.getByText('이전 굽힘')).toBeVisible();
  expect(screen.queryByText('다른 굽힘')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'부위로 보기'}));
  expect(screen.getByText('이전 굽힘')).toBeVisible();
});
