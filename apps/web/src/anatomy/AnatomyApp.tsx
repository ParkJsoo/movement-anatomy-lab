import { LicenseLink } from '../LicenseLink';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AnatomyViewer, type ViewerHandle } from './AnatomyViewer';
import { CLIP_VERSION, EXPLANATION_VERSION, LAYERS, PHASES, REFERENCES, loadAsset, structureExplanation, type AnatomyAsset, type Layer } from './content';
import { calfLink, calfStructure, loadCalf, type CalfPair, type Posture } from './calfReference';
import { mergeBounds } from './motion';
import { useStudies } from './useStudies';
import { CALF_SCENE_KEY, SCENE_KEY, validateScene, type SceneState } from './scene';
import { cameFromDirectory, previousVisit, rememberVisit } from './structureLinks';
import { staticSurface } from './bodyAreas';
import { studyPath } from './StudyDirectory';
import { BodyHome } from './BodyHome';
import './anatomy.css';

function MotionLink({ posture, selected, leave }: { posture: Posture; selected: string | null; leave: () => void }) {
  const { catalog } = useStudies();
  const params = calfLink(catalog?.studies.find(s => s.id === 'heel-raise'), posture, selected);
  return params && <a onClick={leave} className="anatomy-directory-link" href={studyPath+'?'+params}>이 자세로 운동 열기 →</a>;
}

export default function AnatomyApp() {
  const configured = Boolean(import.meta.env.VITE_ANATOMY_STUDIES_URL);
  const params = new URLSearchParams(window.location.search);
  const entry = staticSurface(params.get('area'));
  const original = __DEMO__ || !!entry && params.get('model') === 'original';
  const sceneKey = __DEMO__ ? 'movement-anatomy.demo.leg.v1' : original ? SCENE_KEY : CALF_SCENE_KEY;
  const [oldScene] = useState(() => {
    try { return !!localStorage.getItem(SCENE_KEY); } catch { return false; }
  });
  const [pair, setPair] = useState<CalfPair>();
  const [legacy, setLegacy] = useState<AnatomyAsset>();
  const [posture, setPosture] = useState<Posture>('standing');
  const asset = original ? legacy : pair?.[posture];
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const visit = useRef<unknown>(__DEMO__ ? undefined : previousVisit()?.calf);
  const [entered] = useState(!!entry || !!visit.current);
  const ids = entry ? params.getAll('structure') : [];
  const linked = ids.length === 1 ? calfStructure(ids[0]) : undefined;
  const [selected, setSelected] = useState<string | null>(ids.length ? linked ?? null : entry?.initialStructure ?? 'FJ1437');
  const [layers, setLayers] = useState<Layer[]>(Object.keys(LAYERS) as Layer[]);
  const [isolated, setIsolated] = useState(false);
  const [filter, setFilter] = useState('');
  const [concept, setConcept] = useState(false);
  const [phase, setPhase] = useState(0);
  const [comparison, setComparison] = useState(false);
  const [notice, setNotice] = useState(ids.length && !linked ? '연결된 구조를 확인할 수 없습니다. 목록에서 선택해 주세요.' : '');
  const [ready, setReady] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const viewer = useRef<ViewerHandle>(null);
  const conceptButton = useRef<HTMLButtonElement>(null);
  const conceptHeading = useRef<HTMLHeadingElement>(null);
  const conceptDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!entered) return;
    const controller = new AbortController();
    setLoadError('');
    const { signal } = controller;
    const request = original
      ? loadAsset(signal).then(value => { if (!signal.aborted) setLegacy(value); })
      : loadCalf(signal).then(value => { if (!signal.aborted) setPair(value); });
    request.catch(error => {
      if (!signal.aborted) setLoadError(error instanceof TypeError || error instanceof SyntaxError
        ? '자산을 불러오지 못했습니다. 연결과 파일을 확인한 뒤 다시 시도하세요.'
        : error instanceof Error ? error.message : '자산을 불러오지 못했습니다.');
    });
    return () => controller.abort();
  }, [attempt, entered, original]);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (concept) { conceptDialog.current?.showModal(); conceptHeading.current?.focus(); }
    else if (wasOpen.current) conceptButton.current?.focus();
    wasOpen.current = concept;
  }, [concept]);
  const structure = asset?.manifest.structures.find(s => s.id === selected);
  const reveal = () => {
    stage.current?.querySelector('.anatomy-viewer-shell')?.scrollIntoView({ block: 'nearest' });
  };
  const bringIntoView = (id: string) => {
    const runtime = viewer.current;
    if (runtime?.outsideView(id)) {
      const bounds = runtime.structureBounds(id);
      if (bounds) runtime.focus(bounds);
    }
  };
  const changed = useRef(false);
  useEffect(() => {
    if (!ready) return;
    if (changed.current && selected) bringIntoView(selected);
    changed.current = false;
  }, [posture, selected, ready]);
  const pick = (id: string) => {
    const s = asset?.manifest.structures.find(s => s.id === id);
    if (!s) return;
    changed.current = !ready;
    if (ready) bringIntoView(id);
    setNotice('');
    if (ready) reveal();
    setSelected(id); setLayers(old => old.includes(s.layer) ? old : [...old, s.layer]);
  };
  const toggleLayer = (layer: Layer) => {
    const hiding = layers.includes(layer);
    setLayers(old => hiding ? old.filter(x => x !== layer) : [...old, layer]);
    if (hiding && structure?.layer === layer) { setSelected(null); setIsolated(false); setNotice('선택한 구조의 층을 숨겨 선택을 해제했습니다. 목록에서 다시 선택하면 층도 복원됩니다.'); }
  };
  const restoreAll = () => { setLayers(Object.keys(LAYERS) as Layer[]); setIsolated(false); };
  const inspect = (tendon: boolean) => {
    const runtime = viewer.current;
    const heel = runtime?.structureBounds('FJ3360');
    const other = runtime?.structureBounds(tendon ? 'FJ1405' : 'FJ3192');
    if (!runtime || !heel || !other) return;
    if (tendon) {
      setLayers(['bones', 'deep', 'tendons']);
      setIsolated(false);
    } else restoreAll();
    setFilter('');
    setSelected(tendon ? 'FJ1405' : 'FJ3351');
    runtime.view(tendon ? 'back' : 'side');
    runtime.focus(mergeBounds(heel, other));
    reveal();
    setNotice(tendon ? '표층근을 숨겼습니다. 가자미근과 아킬레스건이 이어지는 곳부터 종골까지 살펴보세요.'
      : '첫째 발허리뼈를 선택했습니다. 뼈만으로 발바닥의 접촉이나 압력을 알 수 없습니다.');
  };
  function snapshot(current: AnatomyAsset): SceneState {
    const { assetVersion, clipVersion = CLIP_VERSION, explanationVersion = EXPLANATION_VERSION } = current.manifest;
    return validateScene({ schemaVersion: 1, assetVersion, clipVersion, explanationVersion,
      time: 0, phase: 'start', selected, layers, isolated, preview: false,
      ...(current.posture && viewer.current?.fitted() ? { fit: true } : {}),
      camera: changed.current && !ready ? null : viewer.current?.camera() ?? null }, current.manifest);
  }
  const save = () => {
    if (!asset) return;
    try {
      const scene = snapshot(asset);
      localStorage.setItem(sceneKey, JSON.stringify(scene));
      setNotice(scene.camera ? '정적 장면을 이 브라우저에 저장했습니다. 선택·표시층·카메라와 자산 버전을 보존합니다.' : '구조 선택·표시층·자산 버전을 저장했습니다. 3D 미사용 상태이므로 카메라는 저장하지 않았습니다.');
    } catch { setNotice('장면을 저장하지 못했습니다. 브라우저 저장 공간 설정을 확인하세요.'); }
  };
  function restore(raw: unknown) {
    if (!asset) return;
    const seated = raw && typeof raw === 'object' && 'assetVersion' in raw &&
      raw.assetVersion === pair?.seated.manifest.assetVersion;
    const saved = pair ? (seated ? pair.seated : pair.standing) : asset;
    const scene = validateScene(raw, saved.manifest);
    if (scene.preview) throw new Error('이 버전에서는 이전에 저장한 동작 미리보기를 열 수 없습니다. 원래 저장 내용은 보존됩니다.');
    if (saved.posture) setPosture(saved.posture);
    setSelected(scene.selected); setLayers(scene.layers); setIsolated(scene.isolated); setFilter('');
    changed.current = false;
    viewer.current?.view(saved.posture && scene.fit ? 'fit' : scene.camera ?? 'fit');
  }
  useEffect(() => {
    if (!visit.current || !asset) return;
    const previous = visit.current;
    visit.current = undefined;
    try { restore(previous); }
    catch { setNotice('이전 화면의 판본을 확인할 수 없어 복원하지 않았습니다.'); }
  }, [asset]);
  const reopen = () => {
    if (!asset) return;
    try {
      const stored = localStorage.getItem(sceneKey);
      if (!stored) { setNotice('이 브라우저에 저장한 장면이 없습니다.'); return; }
      restore(JSON.parse(stored));
      setNotice('저장한 버전의 정적 장면을 다시 열었습니다.');
      if (ready) reveal();
    } catch (error) { setNotice(error instanceof Error && !(error instanceof SyntaxError) ? error.message : '저장한 장면을 열 수 없습니다. 원래 저장 내용은 보존됩니다.'); }
  };
  if (!entered) return <BodyHome configured={configured} />;
  return <div className="anatomy-app">
    <header className="anatomy-header explorer-nav"><a href="/anatomy"><ArrowLeft size={18}/>전신으로</a>
      {cameFromDirectory() && <button onClick={()=>history.back()}>목록으로 돌아가기</button>}
    </header>
    <main className="anatomy-main">

        <div className="anatomy-heading"><h1>종아리와 발목의 연결</h1><span className="anatomy-stage">{original && !__DEMO__ ? '이전 원본 · 오른쪽 하지' : '정적 탐색 · 오른쪽 하지'}</span></div>
        <div className="anatomy-breadcrumb"><span>골반·하지 / 오른쪽 종아리·발목</span></div>
        <div className="anatomy-workspace">
          <aside className="anatomy-sidebar" aria-label="구조 탐색">
            <h2>구조 탐색</h2><label className="anatomy-search">구조 검색<input value={filter} onChange={e => setFilter(e.target.value)} placeholder="가자미근, tibia…" /></label>
            <fieldset><legend>표시층</legend>{(Object.entries(LAYERS) as [Layer, string][]).map(([id, name]) => <label key={id}><input type="checkbox" checked={layers.includes(id)} onChange={() => toggleLayer(id)} />{name}</label>)}</fieldset>
            <p className="anatomy-small">피부·연골·인대·신경·혈관은 포함하지 않습니다.</p>
            <div className="anatomy-structure-list" aria-label="구조 목록">{asset?.manifest.structures.filter(s => `${s.name.ko} ${s.name.en} ${s.id}`.toLowerCase().includes(filter.toLowerCase())).map(s => <button key={s.id} aria-pressed={selected === s.id} onClick={() => pick(s.id)}><span className={`anatomy-dot ${s.layer}`} /><span>{s.name.ko}<small>{s.name.en}</small></span></button>)}</div>
            {asset && !asset.manifest.structures.some(s => `${s.name.ko} ${s.name.en} ${s.id}`.toLowerCase().includes(filter.toLowerCase())) && <p>일치하는 구조가 없습니다.</p>}
          </aside>
          <section ref={stage} className="anatomy-center" aria-label="해부 장면">
            {!original && <div className="calf-postures" role="group" aria-label="뒤꿈치 들기 시작 자세">
              <strong>시작 자세</strong>
              {(['standing', 'seated'] as const).map(p => <button key={p} aria-pressed={posture === p}
                onClick={() => { if (posture !== p) changed.current = true; setPosture(p); setNotice(''); }}>
                {p === 'standing' ? '서서 · 무릎 폄' : '앉아서 · 무릎 굽힘'}
              </button>)}
            </div>}
            <div className="anatomy-toolbar"><div>{([['front', '정면'], ['back', '후면'], ['side', '측면'], ['fit', '전체 맞춤']] as const).map(([id, label]) => <button key={id} disabled={!ready} onClick={() => { viewer.current?.view(id); reveal(); }}>{label}</button>)}</div><button disabled={!selected || !asset} aria-pressed={isolated} onClick={() => setIsolated(v => !v)}>선택 구조 격리</button><button onClick={restoreAll}>주변 구조 복원</button></div>
            {!asset ? <div className="anatomy-loading" role={loadError ? 'alert' : 'status'}><h2>{loadError || '해부 자산을 불러오는 중…'}</h2>{loadError && <button onClick={() => setAttempt(n => n + 1)}>자산 다시 시도</button>}</div> : <AnatomyViewer ref={viewer} onReady={setReady} initialView={asset.posture ? 'fit' : 'back'} asset={asset} selected={selected} layers={layers} isolated={isolated} onPick={pick} />}
            <div className="anatomy-selection"><span className="anatomy-dot selected" /><strong>{structure?.name.ko ?? '구조를 선택하세요'}</strong><span>강조색 = 선택한 구조 · 근활성도 아님</span></div>
            {asset?.posture && <div className="calf-detail">
              <button disabled={!ready} onClick={() => inspect(true)}>힘줄 연결 확대</button>
              <button disabled={!ready} onClick={() => inspect(false)}>앞발과 뒤꿈치 보기</button>
              {configured && <MotionLink posture={posture} selected={selected} leave={() => rememberVisit({ calf: snapshot(asset) })} />}
            </div>}
            <div className="anatomy-motion-gate">
              <div><strong>{original ? (__DEMO__ ? '오른쪽 하지 원본' : '이전 정적 모델') : posture === 'standing' ? '서서 뒤꿈치 들기' : '앉아서 뒤꿈치 들기'}</strong><p>단계별 설명을 읽어도 이 정적 모델의 자세는 바뀌지 않습니다.</p></div>
              {configured
                ? <a className="anatomy-directory-link" href={`${studyPath}?view=exercise`}>운동 목록 열기 →</a>
                : <span className="anatomy-label">운동 장면 미연결</span>}
            </div>
            <div className="anatomy-scene-actions"><button disabled={!asset} onClick={save}>정적 장면 저장</button><button disabled={!asset} onClick={reopen}>저장 장면 다시 열기</button><button aria-expanded={comparison} onClick={() => setComparison(v => !v)}>뒤꿈치 들기 비교 안내</button></div>
            {!__DEMO__ && (original ? <a className="calf-version" href="/anatomy?area=calf">뒤꿈치 들기 시작 자세로 돌아가기</a>
              : oldScene && <a className="calf-version" href="/anatomy?area=calf&model=original">이전 저장용 원본 모델 열기</a>)}
            <p className="anatomy-status" role="status">{notice}</p>
            {comparison && <section className="anatomy-comparison">
              <h3>서 있을 때와 앉아 있을 때 무엇이 달라질까요?</h3>
              <p>무릎을 굽힌 정도와 함께 몸을 지지하는 방식과 부하도 달라집니다. 두 자세의 차이를 무릎 각도만으로 설명할 수는 없습니다.</p>
            </section>}
          </section>
          <aside className="anatomy-explanation" aria-label="구조와 생리 설명">
            <p className="anatomy-eyebrow">선택한 구조</p><h2>{structure?.name.ko ?? '구조 선택'}</h2><p className="anatomy-english">{structure?.name.en}</p>
            <p>{structure ? structureExplanation(structure) : '왼쪽 목록 또는 3D 표면에서 구조를 선택하세요.'}</p>
            {structure && <p className="anatomy-small">이 모형은 아직 해부학 전문가의 검수를 받지 않았습니다.</p>}
            <hr /><h3>동작의 단계별 설명</h3><p className="anatomy-small">목표 동작의 일반 설명입니다. 정적 3D 모델은 아래 단계 선택으로 움직이지 않습니다.</p>
            <div className="anatomy-phases" role="group" aria-label="목표 동작 설명 단계">{PHASES.map((p, i) => <button key={p.id} aria-pressed={phase === i} onClick={() => setPhase(i)}>{p.name}</button>)}</div>
            <p data-testid="phase-explanation">{phase === 0 && !original && posture === 'seated'
              ? '무릎을 굽히고 앉아 앞발과 뒤꿈치를 바닥에 둔 자세입니다. 의자와 반대쪽 다리는 생략합니다.'
              : PHASES[phase].text}</p>
            <button ref={conceptButton} className="anatomy-concept-link" onClick={() => setConcept(true)}>왜 내려갈 때도 힘을 쓰나요? ↗</button>
            <details><summary>근거와 표현의 한계</summary>
              {structure && <p>선택한 구조의 원본 번호 · {structure.id} · {structure.conceptId}</p>}
              <p>일반적인 구조와 생리 사실을 자체 문장으로 설명합니다. 실제 힘·근활성·근섬유 길이 또는 개인의 운동 적합성을 계산하지 않습니다.</p><ul>{REFERENCES.map(r => <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer">{r.label}</a></li>)}</ul><p>AI로 자료를 대조했습니다. 전문가의 해부학·동작 검수와 사용자 연구는 아직 진행하지 않았습니다.</p></details>
          </aside>
        </div>

      <footer className="anatomy-footer">
        <p><a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html">BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></p>
        <p><a href="/anatomy/manifest.json">Release 4.0 원본 목록</a> · {original ? '원본 좌표와 삼각형을 보존하고 표시용 법선과 색상을 추가했습니다.' :
          <>뼈와 근육 사이 간격과 힘줄 연결부를 조정한 뒤꿈치 들기의 첫 자세입니다. 부착 위치를 정할 때 <a href="https://www.z-anatomy.com/">Z-Anatomy 기여자</a>의 주석을 참고했습니다 · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></>}</p>
        <LicenseLink />
      </footer>
    </main>
    {concept && <dialog ref={conceptDialog} className="anatomy-concept-overlay" aria-labelledby="concept-title" onCancel={e => { e.preventDefault(); setConcept(false); conceptButton.current?.focus(); }}><section className="anatomy-concept">
      <p className="anatomy-eyebrow">생리 개념 · 독립적인 설명 도식</p><h2 id="concept-title" tabIndex={-1} ref={conceptHeading}>힘을 내는 것과 짧아지는 것은 다릅니다</h2>
      <p>근육은 짧아지거나, 길이가 거의 유지되거나, 길어지는 조건에서도 힘을 낼 수 있습니다. 천천히 뒤꿈치를 내릴 때도 발바닥굽힘근이 하강을 제어하는 데 관여할 수 있습니다.</p>
      <svg viewBox="0 0 640 175" role="img" aria-label="힘을 내는 동안 근육 길이가 짧아짐, 유지됨, 길어짐의 세 조건을 나란히 보여주는 개념 도식"><g fill="#e4efea" stroke="#237b6b" strokeWidth="2"><rect x="48" y="45" width="100" height="48" rx="20" /><rect x="242" y="45" width="140" height="48" rx="20" /><rect x="438" y="45" width="180" height="48" rx="20" /></g><g textAnchor="middle" fill="#264d43" fontSize="15"><text x="98" y="127">짧아지는 조건</text><text x="312" y="127">유지되는 조건</text><text x="528" y="127">길어지는 조건</text></g></svg>
      <p>이 도형은 실제 근육 형태나 특정 운동 프레임을 재현하지 않습니다. 근육–힘줄 단위의 길이와 내부 근섬유 길이는 같지 않을 수 있으며, 실제 건 변형률·칼슘·ATP 상태도 계산하지 않습니다.</p>
      <p className="anatomy-small">현재 선택한 설명: {PHASES[phase].name}. 3D 장면과 개념 도식은 서로 다른 표현입니다.</p>
      <button autoFocus onClick={() => setConcept(false)}>같은 해부 장면으로 돌아가기</button>
    </section></dialog>}
  </div>;
}
