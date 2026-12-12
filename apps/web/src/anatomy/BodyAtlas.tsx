import { useMemo, useState } from 'react';
import { BODY_GROUPS } from './bodyAreas';
import { areas, displayName, focusFor, initialArea, type Area, type Surface } from './atlas';
import { AtlasView } from './AtlasView';
import { configuredCatalog, useStudies } from './useStudies';
import { studyPath } from './StudyDirectory';
import './anatomy.css';
import './motionStudy.css';
import './atlas.css';
import { conditionAt } from './conditions';
import { ConditionGuide, ConditionLinks } from './ConditionGuide';

const layers = { bone: '뼈', muscle: '근육', band: '힘줄·지지띠' };

export default function BodyAtlas() {
  const topic = conditionAt(new URLSearchParams(location.search).get('condition'));
  const { catalog, error, retry } = useStudies();
  const [area, setArea] = useState(() => initialArea(new URLSearchParams(location.search).get('area')));
  const [focus, setFocus] = useState(() => focusFor(area, false));
  const [items, setItems] = useState<Surface[]>([]);
  const [selected, setSelected] = useState<Surface | null>(null);
  const [solo, setSolo] = useState(false);
  const [left, setLeft] = useState(false);
  const [shown, setShown] = useState(Object.keys(layers));
  const camera = useMemo(() => solo && selected ? { ...selected.fit, back: focus.back } : focus, [solo, selected, focus]);
  const region = areas.find(item => item.id === area)?.label ?? '전신';
  const structures = items.filter(item => area === 'all' || item.area === area);
  const visible = new Set(items.filter(item => shown.includes(item.layer) && (!solo || selected?.id === item.id)).map(item => item.id));
  const studies = catalog?.studies.filter(study => area === 'all' || study.bodyAreas?.includes(area));

  function go(next: Area, otherSide = left) {
    setArea(next);
    setLeft(otherSide);
    setFocus(focusFor(next, otherSide));
    setSelected(null);
    setSolo(false);
    setShown(Object.keys(layers));
  }
  function pick(item: Surface) {
    const otherSide = item.side === 'left';
    if (item.area !== area || otherSide !== left) {
      setArea(item.area);
      setLeft(otherSide);
      setFocus(focusFor(item.area, otherSide));
    }
    if (!shown.includes(item.layer)) setShown([...shown, item.layer]);
    setSelected(item);
  }

  return <div className="anatomy-app atlas">
    <header className="anatomy-header"><a href="/anatomy" className="anatomy-brand">Movement Anatomy Lab</a>
      <a href="/anatomy">탐색 홈</a></header>
    <main>
      {topic ? <ConditionGuide topic={topic} /> : <>
      <div className="atlas-heading"><h1>전신 지도</h1><span>정적 구조 탐색</span></div>
      <div className="atlas-grid">
        <section className="atlas-panel">
          <div className="atlas-row">
            <label>부위 <select aria-label="부위" value={area} onChange={event => go(initialArea(event.target.value))}>
              <option value="all">전신</option>
              {BODY_GROUPS.map(group => <optgroup key={group.id} label={group.label}>
                {group.areas.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </optgroup>)}
            </select></label>
            <button onClick={() => go('all', false)}>전체 복원</button>
          </div>
          <AtlasView focus={camera} visible={visible} selected={selected?.id ?? null} onSelect={pick} onLoad={setItems} />
          <div className="atlas-row">
            <button onClick={() => setFocus({ ...focus, back: false })}>앞</button>
            <button onClick={() => setFocus({ ...focus, back: true })}>뒤</button>
            {focus.center[0] !== 0 && <>
              <button aria-pressed={!left} onClick={() => go(area, false)}>오른쪽</button>
              <button aria-pressed={left} onClick={() => go(area, true)}>왼쪽</button>
            </>}
          </div>
          {!visible.size && items.length > 0 && <p role="status">표시층이 모두 꺼져 있습니다. 전체 복원으로 돌아가세요.</p>}
          <p>드래그로 회전하고 두 손가락이나 스크롤로 확대하세요.</p>
        </section>
        <aside>
          <h2>{region}</h2>
          <div className="atlas-row">{Object.entries(layers).map(([key,label]) => <label key={key}>
            <input type="checkbox" checked={shown.includes(key)} onChange={() => {
              if (selected?.layer === key) { setSelected(null); setSolo(false); }
              setShown(shown.includes(key) ? shown.filter(k => k !== key) : [...shown,key]);
            }} /> {label}</label>)}</div>
          <label>구조 찾기
            <select aria-label="구조 찾기" value={selected?.id ?? ''} disabled={!items.length} onChange={e => {
              const item = items.find(s => s.id === e.target.value);
              if (item) pick(item);
              else { setSelected(null); setSolo(false); }
            }}>
              <option value="">구조 선택</option>
              {structures.map(s => <option value={s.id} key={s.id}>{displayName(s)}</option>)}
            </select>
          </label>
          <div className="atlas-row"><button disabled={!selected} aria-pressed={solo} onClick={() => setSolo(!solo)}>선택만 보기</button>
            {selected && <strong>{displayName(selected)}</strong>}</div>
          <p>청록색은 선택한 구조입니다. 목록에는 주요 구조만 포함하며, 각 구조는 대표 부위 한 곳에 분류했습니다.</p>
          <ConditionLinks area={area} />
          <hr />
          <h2>연결된 운동</h2>
          {!configuredCatalog ? <p>이 환경에는 운동 카탈로그가 연결되지 않았습니다.</p> :
            error ? <div role="alert">{error} <button onClick={retry}>다시 불러오기</button></div> :
            !studies ? <p role="status">운동을 확인하는 중…</p> :
            studies.length ? studies.map(study => <a className="atlas-link" key={study.id}
              href={studyPath+'?study='+encodeURIComponent(study.id)}>{study.label} 비교 →</a>) :
            <p>이 부위에 연결된 운동 장면이 없습니다.</p>}
        </aside>
      </div>
      </>}
      <footer><a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html">BodyParts3D</a>, © The Database Center for Life Science licensed under
        <a href="https://creativecommons.org/licenses/by/4.0/"> CC Attribution 4.0 International</a>.
        <p>4.0 축소 모델에서 주요 구조를 골라 좌표계와 파일 형식을 변환했습니다. 오른쪽 목빗근에 섞인 반대편 삼각형 20개를 제외했습니다. 표면이 일부 겹치거나 떨어져 있어 관절 간격과 부착 경계를 측정할 수 없습니다.</p>
      </footer>
    </main>
  </div>;
}
