import { LicenseLink } from '../LicenseLink';
import { calfStructure } from './calfReference';
import { ArrowLeft } from 'lucide-react';
import { wristSelection } from './wristParts';
import { availableJoints } from './useJointVisit';
import { JointEntry, elbowSelection } from './ElbowEntry';
import { MuscleAttachment } from './MuscleAttachment';
import { DepthControls } from './DepthControls';
import { depthFocus, depthGroups, depthView, type Depth } from './muscleDepth';
import { allSolid, showSurface, validDisplay } from './surfaceDisplay';
import { DisplayControls } from './DisplayControls';
import { useEffect, useMemo, useRef, useState } from 'react';
import { returnToStudy, cameFrom, cameFromDirectory, previousVisit, rememberVisit, studiesFor } from './structureLinks';
import { BODY_GROUPS } from './bodyAreas';
import { atlasPath, areas, displayName, focusFor, initialArea, validCamera, type AtlasCamera, type Area, type Surface } from './atlas';
import { AtlasView } from './AtlasView';
import { AtlasSearchInput } from './atlasSearchInput';
import { alternativeName } from './atlasSearch';
import { configuredCatalog, useStudies } from './useStudies';
import { studyPath } from './StudyDirectory';
import { forStructure } from './motionStructures';
import { motions, motionUrl } from './motions';
import './anatomy.css';
import './motionStudy.css';
import './atlas.css';
import { conditionAt } from './conditions';
import { ConditionGuide, ConditionLinks } from './ConditionGuide';

const layers = { bone: '뼈', muscle: '근육', band: '힘줄·지지띠', disc: '척추사이원반' };

export default function BodyAtlas() {
  const [topic, setTopic] = useState(() => conditionAt(new URLSearchParams(location.search).get('condition')));
  const fromMap = cameFrom(atlasPath) && !new URL(document.referrer).searchParams.has('condition');
  // Phase links use a fragment, which is absent from document.referrer.
  const fromDirectory = cameFromDirectory() && new URLSearchParams(location.search).get('from')!=='study';
  const fromStudy = !topic && !fromDirectory && cameFrom(studyPath) &&
    (new URLSearchParams(location.search).has('structure') || new URLSearchParams(location.search).get('from') === 'study');
  const [query, setQuery] = useState('');
  const { catalog, error, retry } = useStudies();
  const {elbow,wrist} = availableJoints(catalog?.studies);
  const [area, setArea] = useState(() => initialArea(new URLSearchParams(location.search).get('area')));
  const [focus, setFocus] = useState(() => focusFor(area, false));
  const [items, setItems] = useState<Surface[]>([]);
  const [selected, setSelected] = useState<Surface | null>(null);
  const [depth, setDepth] = useState<Depth>();
  const groups = useMemo(() => depthGroups(items), [items]);
  const active = depthView(groups, depth);
  const related = selected && groups.filter(g =>
    (selected.side === 'left' ? g.left : g.right).all.some(item => item.id === selected.id));
  const [solo, setSolo] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [left, setLeft] = useState(false);
  const [display, setDisplay] = useState(allSolid);
  const [shown, setShown] = useState(Object.keys(layers));
  const pose = useRef<AtlasCamera | null>(null);
  const [restored, setRestored] = useState<AtlasCamera>();
  const [problem, setProblem] = useState('');
  const entered = useRef(false);
  const ids = new URLSearchParams(location.search).getAll('structure');
  const linked = !ids.length ? null : ids.length === 1 ? ids[0] : '';
  const camera = useMemo(() => (solo || zoomed) && selected ? { ...selected.fit, back: focus.back } : focus,
    [solo, zoomed, selected, focus]);
  const view = useMemo(() => restored ? { ...camera, camera: restored } : camera, [camera, restored]);
  const exact = selected && catalog ? studiesFor(catalog.studies, selected.id) : [];
  const opposite = selected?.side && catalog && !exact.length ? items.find(item =>
    item.side === (selected.side === 'left' ? 'right' : 'left') &&
    item.area === selected.area && item.layer === selected.layer && item.label === selected.label &&
    studiesFor(catalog.studies, item.id).length > 0) : undefined;
  const alternative = selected && alternativeName(selected.label);
  const region = areas.find(item => item.id === area)?.label ?? '전신';
  const linkedMotions = selected ? forStructure(motions,selected) : [];
  const fullBody = [...new Set([...linkedMotions,...motions.filter(motion => area === 'all' || motion.areas.includes(area))])];
  const structures = items.filter(item => area === 'all' || item.area === area);
  const visible = active ? new Set(active.visible.map(s => s.id)) : new Set(items.filter(item => shown.includes(item.layer) && !display.hidden.includes(item.id) && (!solo || selected?.id === item.id)).map(item => item.id));
  const studies = catalog?.studies.filter(study => (area === 'all' || study.bodyAreas?.includes(area)) &&
    !exact.some(row => row.study === study));

  function leave() {
    rememberVisit({ map: { area, left, query, back:focus.back, selected:selected?.id ?? null, solo, zoomed, shown, display, depth, pose:pose.current } });
  }
  useEffect(() => {
    if (!items.length) return;
    const ids = new Set(items.map(item => item.id));
    if (!validDisplay(display, ids, selected?.id ?? null)) setDisplay(allSolid);
    if (shown.length && !items.some(item => shown.includes(item.layer))) {
      setShown(Object.keys(layers));
    }
    if (depth && !active) {
      setDepth(undefined);
      setRestored(undefined);
      setFocus(focusFor(area,left));
      setProblem('비교에 필요한 근육이 없어 주변 구조로 돌아왔습니다.');
    }
    if (selected && !items.some(item => item.id === selected.id)) {
      clear();
      setProblem('다시 불러온 지도에 해당 구조가 없어 선택을 해제했습니다.');
      return;
    }
    if (entered.current) return;
    const saved = previousVisit()?.map;
    const id = saved && Object.hasOwn(saved,'selected') ? saved.selected : linked;
    const item = items.find(row => row.id === id);
    if (id != null && !item) {
      setProblem('지도에서 해당 구조를 찾지 못했습니다. 이름을 검색해 주세요.');
      return;
    }
    entered.current = true;
    if (item) pick(item, true);
    if (!saved) return;
    if (typeof saved.query === 'string') setQuery(saved.query);
    const region = item?.area ?? initialArea(saved.area);
    const otherSide = item?.side ? item.side === 'left' : saved.left === true;
    setArea(region);
    setLeft(otherSide);
    const preset = focusFor(region, otherSide);
    if (typeof saved.back === 'boolean') preset.back = saved.back;
    setFocus(preset);
    if (Array.isArray(saved.shown) &&
        saved.shown.every((layer: unknown) => typeof layer === 'string' && Object.hasOwn(layers, layer)) &&
        (!item || saved.shown.includes(item.layer))) {
      if (validDisplay(saved.display, ids, item?.id ?? null)) setDisplay(saved.display);
      setShown(saved.shown);
      setSolo(!!item && saved.solo === true);
      setZoomed(!!item && saved.zoomed === true);
      if (item && saved.depth) {
        const comparison = depthView(groups, saved.depth);
        if (!comparison?.visible.includes(item)) {
          setProblem('근육 깊이 비교를 복원할 수 없어 주변 구조를 표시합니다.');
          return;
        }
        setDepth(saved.depth);
        setFocus(depthFocus(comparison.group, saved.depth.left));
      }
      if (validCamera(saved.pose)) setRestored(saved.pose);
    }
  }, [items, linked, selected, shown, display, depth]);

  function compare(next: Depth, target?: Surface) {
    const scene = depthView(groups, next);
    if (!scene) return;
    const sameGroup = depth?.id === next.id;
    const prior = sameGroup && active && selected ? active.side.all.findIndex(s => s.id === selected.id) : -1;
    const candidate = target ?? (prior >= 0 ? scene.side.all[prior] : selected);
    const item = scene.visible.find(s => s.id === candidate?.id) ?? (
      next.mode === 'outer' ? scene.side.outer[0] : scene.side.inner[0]);
    entered.current = true;
    if (!sameGroup || depth.left !== next.left) {
      setRestored(undefined);
      setFocus(depthFocus(scene.group, next.left));
    }
    setProblem('');
    setDepth(next);
    setSelected(item);
    setArea(item.area);
    setLeft(next.left);
    setZoomed(false);
    setSolo(false);
    setDisplay(current => showSurface(current, item.id));
    if (!shown.includes('muscle')) setShown([...shown,'muscle']);
  }

  function clear() {
    setDepth(undefined);
    setRestored(undefined);
    setProblem('');
    setSelected(null);
    setSolo(false);
    setZoomed(false);
  }
  function go(next: Area, otherSide = left) {
    setDisplay(allSolid);
    setArea(next);
    setQuery('');
    setLeft(otherSide);
    setFocus(focusFor(next, otherSide));
    clear();
    setShown(Object.keys(layers));
  }
  function pick(item: Surface, fromList = false) {
    if (active && depth && !fromList) return compare(depth, item);
    setDepth(undefined);
    entered.current = true;
    setDisplay(current => showSurface(current, item.id));
    setRestored(undefined);
    setProblem('');
    const otherSide = item.side === 'left';
    if (fromList || item.area !== area || otherSide !== left) {
      setArea(item.area);
      setLeft(otherSide);
      const next = focusFor(item.area, otherSide);
      if (fromList && /큰볼기근|중간볼기근|반힘줄근|반막근|오금근|넙다리두갈래근|위팔세갈래근|노쪽손목폄근|장딴지근|가자미근|아킬레스건/.test(item.label)) next.back = true;
      if (fromList && /앞정강근|어깨밑근|빗장부분/.test(item.label)) next.back = false;
      setFocus(next);
    }
    if (!shown.includes(item.layer)) setShown([...shown, item.layer]);
    setZoomed(false);
    setSelected(item);
  }

  const motionLinks = fullBody.length>0 && <section className="atlas-motions" aria-labelledby="atlas-motions-title">
    <h2 id="atlas-motions-title">{area === 'all' ? '전신 운동' : region+' 관련 전신 운동'}</h2>
    {selected && <p>선택한 구조를 따라가며 운동을 볼 수 있습니다.</p>}
    <div>{fullBody.map(motion =>
      <a key={motion.id} aria-label={'전신 '+motion.label} href={motionUrl(motion.id,selected?.id)} onClick={leave}>
        {motion.label}
      </a>)}</div>
  </section>;

  return <div className="anatomy-app atlas">
    <header className="anatomy-header explorer-nav">
      <a href="/anatomy"><ArrowLeft size={18}/>전신으로</a>
      {fromDirectory && <button onClick={()=>history.back()}>목록으로 돌아가기</button>}
      {fromStudy && <button onClick={returnToStudy}>운동으로 돌아가기</button>}
    </header>
    <main>
      {topic ? <ConditionGuide key={topic.id} topic={topic} returnToMap={fromMap} choose={fromMap || fromDirectory ? next => {
        history.replaceState(history.state, '', '?condition=' + next.id);
        setTopic(next);
      } : undefined} /> : <>
      <div className="atlas-heading"><h1>상세 지도</h1><span>정적 구조 탐색</span></div>
      <div className="atlas-grid">
        <section className="atlas-panel">
          <AtlasSearchInput leave={leave} query={query} setQuery={setQuery} items={items} pick={item => pick(item, true)} />
          {!active && <div className="atlas-row">
            <label>부위 <select aria-label="부위" value={area} onChange={event => go(initialArea(event.target.value))}>
              <option value="all">전신</option>
              {BODY_GROUPS.map(group => <optgroup key={group.id} label={group.label}>
                {group.areas.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </optgroup>)}
            </select></label>
            <button onClick={() => go('all', false)}>전체 복원</button>
          </div>}
          {!!groups.length && <div className="atlas-row depth-menu">
            <label>근육 깊이 <select aria-label="근육 깊이" value={depth?.id ?? ''} onChange={e => {
              if (e.target.value) compare({id:e.target.value,left,mode:'fade'});
              else if (selected) pick(selected,true);
            }}>
              <option value="">겉과 속 비교하기</option>
              {groups.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select></label>
            {active && <button onClick={() => go('all',false)}>전체 복원</button>}
          </div>}
          {active && selected && <div className="depth-caption">
            <span>{active.side.outer.some(s => s.id === selected.id) ? '겉' : '속'}</span>
            {displayName(selected)}
          </div>}
          {problem && <p role="alert">{problem}</p>}
          <AtlasView display={active ? {hidden:[],faded:active.faded} : display} focus={view} onCamera={state => { pose.current = state; }} visible={visible} selected={selected?.id ?? null} onSelect={item => pick(item)} onLoad={setItems} />
          {active && depth && selected && <DepthControls group={active.group} depth={depth} selected={selected.id}
            change={compare} close={() => pick(selected,true)} />}
          {!selected && <DisplayControls display={display} change={setDisplay} />}
          {selected && <div className="atlas-selection">
            <div role="status">
              <strong>{displayName(selected)}{alternative && ' (' + alternative + ')'}</strong>
              <span>{selected.en}</span>
            </div>
            {!active && <>
              {related && !!related.length && <div className="atlas-row">
                {related.map(g => <button key={g.id} onClick={() => compare({id:g.id,left,mode:'fade'})}>
                  {g.label} 겉과 속 비교
                </button>)}
              </div>}
              <div className="atlas-row">
                <button aria-pressed={zoomed} disabled={solo} onClick={() => { setRestored(undefined); setZoomed(!zoomed); }}>선택 구조 확대</button>
                <button aria-pressed={solo} onClick={() => { setRestored(undefined); setSolo(!solo); }}>선택만 보기</button>
                <button onClick={clear}>선택 해제</button>
                {selected.side === 'right' && calfStructure(selected.id) &&
                  <a className="calf-version" onClick={leave} href={'/anatomy?area=calf&structure='+selected.id}>{__DEMO__ ? '오른쪽 하지 원본 보기' : '뒤꿈치 들기 시작 자세로 보기'}</a>}
              </div>
              <DisplayControls display={display} selection={selected.id} change={next => {
                setDisplay(next);
                if (next.hidden.includes(selected.id)) {
                  clear();
                  setRestored(pose.current ?? undefined);
                }
              }} />
            </>}
            {elbow && selected.side === 'right' && elbowSelection(elbow,[selected.id]) &&
              <JointEntry study={elbow} url={catalog?.url} selected={selected.id}
                onReturn={()=>document.querySelector('.atlas-canvas:not([hidden]), .atlas-still')?.scrollIntoView({block:'center'})} />}
            {wrist && selected.side === 'right' && wristSelection(wrist,[selected.id]) &&
              <JointEntry study={wrist} url={catalog?.url} selected={selected.id}
                onReturn={()=>document.querySelector('.atlas-canvas:not([hidden]), .atlas-still')?.scrollIntoView({block:'center'})} />}
            {motionLinks}
            <MuscleAttachment id={selected.id} />
            {catalog && <section className="surface-exercises" aria-label="선택한 구조가 표시되는 운동">
              <h2>이 구조가 보이는 비교 장면</h2>
              {exact.length ? exact.map(({study,params,variants}) =>
                <a key={study.id} onClick={leave} href={studyPath + '?' + params}>
                  {study.label}{variants.length === 1 && ' · ' + study.clips[variants[0]].label} →</a>)
                : opposite ? <>
                  <p>비교 장면에서는 {opposite.side === 'right' ? '오른쪽' : '왼쪽'} {opposite.label}만 볼 수 있습니다.</p>
                  <button onClick={() => pick(opposite, true)}>{opposite.side === 'right' ? '오른쪽' : '왼쪽'} 구조 선택</button>
                </> : <p>이 구조로 바로 열 수 있는 비교 장면이 없습니다.</p>}
            </section>}
          </div>}
          {!active && <div className="atlas-row">
            <button onClick={() => { setRestored(undefined); setFocus({ ...focus, back: false }); }}>앞</button>
            <button onClick={() => { setRestored(undefined); setFocus({ ...focus, back: true }); }}>뒤</button>
            {focus.center[0] !== 0 && <>
              <button aria-pressed={!left} onClick={() => go(area, false)}>오른쪽</button>
              <button aria-pressed={left} onClick={() => go(area, true)}>왼쪽</button>
            </>}
          </div>}
          {!visible.size && items.length > 0 && <p role="status">현재 보이는 구조가 없습니다. 전체 복원을 눌러 다시 표시하세요.</p>}
          <p className="atlas-touch-help">드래그로 회전하고 두 손가락이나 스크롤로 확대하세요.</p>
        </section>
        <aside>
          <h2>{region}</h2>
          {!active && <div className="atlas-row">{Object.entries(layers).filter(([key]) => items.some(s => s.layer === key)).map(([key,label]) => <label key={key}>
            <input type="checkbox" checked={shown.includes(key)} onChange={() => {
              if (selected?.layer === key) clear();
              else setSolo(false);
              setShown(shown.includes(key) ? shown.filter(k => k !== key) : [...shown,key]);
            }} /> {label}</label>)}</div>}
          {!active && <label>구조 찾기
            <select aria-label="구조 찾기" value={selected?.id ?? ''} disabled={!items.length} onChange={e => {
              const item = items.find(s => s.id === e.target.value);
              if (item) pick(item, true);
              else clear();
            }}>
              <option value="">구조 선택</option>
              {structures.map(s => <option value={s.id} key={s.id}>{displayName(s)}{display.hidden.includes(s.id) ? ' · 숨김' : display.faded.includes(s.id) ? ' · 반투명' : ''}</option>)}
            </select>
          </label>}
          <p>청록색은 선택한 구조입니다. 목록에는 주요 구조만 포함하며, 각 구조는 대표 부위 한 곳에 분류했습니다.</p>
          {!selected && motionLinks}
          <ConditionLinks area={area} selected={selected?.id ?? null} leave={leave} />
          <hr />
          <h2>{selected ? '같은 부위의 다른 비교 장면' : '운동 비교 장면'}</h2>
          {!configuredCatalog ? <p>비교 장면에는 별도 운동 자료가 필요합니다.</p> :
            error ? <div role="alert">{error} <button onClick={retry}>다시 불러오기</button></div> :
            !studies ? <p role="status">비교 장면을 확인하는 중…</p> :
            studies.length ? studies.map(study => <a className="atlas-link" key={study.id} onClick={leave}
              href={studyPath+'?study='+encodeURIComponent(study.id)}>{study.label} 비교 →</a>) :
            <p>{selected ? '같은 부위의 다른 비교 장면이 없습니다.' : '이 부위에 연결된 비교 장면이 없습니다.'}</p>}
        </aside>
      </div>
      </>}
      <footer><a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html">BodyParts3D</a>, © The Database Center for Life Science licensed under
        <a href="https://creativecommons.org/licenses/by/4.0/"> CC Attribution 4.0 International</a>.
        <p>4.0 축소 모델에서 주요 구조를 골라 좌표계와 파일 형식을 변환했습니다. 오른쪽 목빗근에 섞인 반대편 삼각형 20개를 제외했습니다. 표면이 일부 겹치거나 떨어져 있어 관절 간격과 부착 경계를 측정할 수 없습니다.</p>
        <LicenseLink />
      </footer>
    </main>
  </div>;
}
