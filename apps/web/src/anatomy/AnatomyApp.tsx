import { useEffect, useRef, useState } from 'react';
import { AnatomyViewer, type ViewerHandle } from './AnatomyViewer';
import { CLIP_VERSION, EXPLANATION_VERSION, LAYERS, PHASES, REFERENCES, loadAsset, structureExplanation, type AnatomyAsset, type Layer } from './content';
import { SCENE_KEY, validateScene, type SceneState } from './scene';
import { staticSurface } from './bodyAreas';
import { Preview, PreviewCredits, studyPath } from './StudyDirectory';
import { useStudies } from './useStudies';
import { JointEntry } from './ElbowEntry';
import { supportsWrist } from './wristPose';
import { supportsElbow } from './elbowPose';
import { ArrowRight, ArrowUpRight, Map, Search, Layers, Activity } from 'lucide-react';
import './anatomy.css';

function DiscoveryHome({configured,enter}:{configured:boolean; enter:()=>void}) {
  const {catalog, error, retry} = useStudies();
  const elbow=catalog?.studies.find(supportsElbow);
  const wrist=catalog?.studies.find(supportsWrist);
  const joints=[elbow,wrist].filter(study=>study!==undefined);
  const feature=catalog?.studies[0];
  return <section className="discovery-home" aria-label="부위와 운동 선택">
    <div className="discovery-lead">
      <div>
        <h1>운동으로 살펴보는<br/>3D 인체 해부</h1>
        {configured && <form action={studyPath} role="search">
          <Search aria-hidden size={21}/>
          <input name="q" type="search" aria-label="운동·부위·부상 검색" placeholder="운동·근육·뼈·부상 검색" />
          <button aria-label="검색"><ArrowRight size={22} /></button>
        </form>}
        <div className="discovery-links">
          {configured && <a href={studyPath+'?view=exercise'}><Activity size={19}/>운동 목록 열기</a>}
          <a href="/anatomy/atlas"><Map size={19}/>3D 전신 지도 열기</a>
        </div>
      </div>
      {catalog && joints.length ? <section className="home-joints" aria-label="관절 직접 움직이기">
        <h2>어디를 움직여 볼까요?</h2>
        <div>{joints.map(study=><JointEntry key={study.id} study={study} url={catalog.url}
          preview={<Preview study={study} url={catalog.url}/>}/>)}</div>
        <p>{elbow && wrist ? '오른쪽 팔꿈치와 손목' : elbow ? '오른쪽 팔꿈치' : '오른쪽 손목'}만 직접 조작할 수 있어요.</p>
      </section> : configured && !catalog && !error ?
        <p role="status">직접 움직일 수 있는 관절을 확인하고 있어요…</p> :
        feature && catalog ? <a className="discovery-cover"
        href={studyPath+'?study='+encodeURIComponent(feature.id)}>
        <Preview key={feature.id} study={feature} url={catalog.url}/>
        <span className="cover-label">
          <span>운동 재생 · {feature.region}</span>
          <strong>{feature.label}</strong>
        </span>
        <ArrowUpRight aria-hidden size={26}/>
      </a> : <a className="discovery-cover" href="/anatomy/atlas">
        <span className="exercise-preview"><img src="/anatomy/static/atlas.jpg" alt="전신 앞면의 근육과 뼈" /></span>
        <span className="cover-label"><span>전신 지도</span><strong>근육과 뼈 찾아보기</strong></span>
        <ArrowUpRight aria-hidden size={26}/>
      </a>}
    </div>
    {error && <p role="alert">운동 목록을 불러오지 못했어요. <button onClick={retry}>다시 시도</button></p>}
    <div className="discovery-more">
      {configured ? <a href={studyPath+'?view=area'}><Layers size={20}/>부위별 운동 찾기<ArrowRight size={18}/></a> :
        <button onClick={enter}><Activity size={20}/>서서 뒤꿈치 들기 · 단계 설명<ArrowRight size={18}/></button>}
      <button onClick={enter} aria-label="골반·하지 종아리와 발목 자세히 보기"><Search size={20}/>종아리와 발목 자세히 보기<ArrowRight size={18}/></button>
    </div>
    {!configured && <p>이 환경에는 재생하거나 비교할 운동 장면이 연결되어 있지 않습니다.</p>}
    {feature ? <PreviewCredits studies={joints.length ? joints : [feature]}/> :
      <details className="preview-credits"><summary>장면 출처와 이용 조건</summary>
        <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html">BodyParts3D</a> © The Database Center for Life Science · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · 4.0 축소 모델의 주요 구조를 골라 좌표계와 파일 형식을 변환하고 정면을 표시했습니다.
      </details>}
  </section>;
}

export default function AnatomyApp() {
  const configured = Boolean(import.meta.env.VITE_ANATOMY_STUDIES_URL);
  const entry = staticSurface(new URLSearchParams(window.location.search).get('area'));
  const [asset, setAsset] = useState<AnatomyAsset | null>(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [entered, setEntered] = useState(!!entry);
  const [selected, setSelected] = useState<string | null>(entry?.initialStructure ?? 'FJ1437');
  const [layers, setLayers] = useState<Layer[]>(Object.keys(LAYERS) as Layer[]);
  const [isolated, setIsolated] = useState(false);
  const [filter, setFilter] = useState('');
  const [concept, setConcept] = useState(false);
  const [phase, setPhase] = useState(0);
  const [comparison, setComparison] = useState(false);
  const [notice, setNotice] = useState('');
  const viewer = useRef<ViewerHandle>(null);
  const conceptButton = useRef<HTMLButtonElement>(null);
  const conceptHeading = useRef<HTMLHeadingElement>(null);
  const conceptDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    loadAsset(controller.signal).then(value => { if (!controller.signal.aborted) setAsset(value); }).catch(error => { if (!controller.signal.aborted) setLoadError(error instanceof TypeError || error instanceof SyntaxError ? '자산을 불러오지 못했습니다. 연결과 파일을 확인한 뒤 다시 시도하세요.' : error instanceof Error ? error.message : '자산을 불러오지 못했습니다.'); });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => {
    if (concept) { conceptDialog.current?.showModal(); conceptHeading.current?.focus(); }
    else conceptButton.current?.focus();
  }, [concept]);
  const structure = asset?.manifest.structures.find(s => s.id === selected);
  const pick = (id: string) => {
    const s = asset?.manifest.structures.find(s => s.id === id);
    if (!s) return;
    setSelected(id); setLayers(old => old.includes(s.layer) ? old : [...old, s.layer]);
  };
  const toggleLayer = (layer: Layer) => {
    const hiding = layers.includes(layer);
    setLayers(old => hiding ? old.filter(x => x !== layer) : [...old, layer]);
    if (hiding && structure?.layer === layer) { setSelected(null); setIsolated(false); setNotice('선택한 구조의 층을 숨겨 선택을 해제했습니다. 목록에서 다시 선택하면 층도 복원됩니다.'); }
  };
  const restoreAll = () => { setLayers(Object.keys(LAYERS) as Layer[]); setIsolated(false); };
  const save = () => {
    if (!asset) return;
    const scene: SceneState = { schemaVersion: 1, assetVersion: asset.manifest.assetVersion, clipVersion: CLIP_VERSION, explanationVersion: EXPLANATION_VERSION, time: 0, phase: 'start', selected, layers, isolated, preview: false, camera: viewer.current?.camera() ?? null };
    try {
      validateScene(scene, asset.manifest);
      localStorage.setItem(SCENE_KEY, JSON.stringify(scene));
      setNotice(scene.camera ? '정적 장면을 이 브라우저에 저장했습니다. 선택·표시층·카메라와 자산 버전을 보존합니다.' : '구조 선택·표시층·자산 버전을 저장했습니다. 3D 미사용 상태이므로 카메라는 저장하지 않았습니다.');
    } catch { setNotice('장면을 저장하지 못했습니다. 브라우저 저장 공간 설정을 확인하세요.'); }
  };
  const reopen = () => {
    if (!asset) return;
    try {
      const stored = localStorage.getItem(SCENE_KEY);
      if (!stored) { setNotice('이 브라우저에 저장한 장면이 없습니다.'); return; }
      const scene = validateScene(JSON.parse(stored), asset.manifest);
      if (scene.preview) throw new Error('이 버전에서는 제작용 동작을 열 수 없습니다. 원래 저장 내용은 보존됩니다.');
      setSelected(scene.selected); setLayers(scene.layers); setIsolated(scene.isolated);
      if (scene.camera) viewer.current?.view(scene.camera);
      setNotice('저장한 버전의 정적 장면을 다시 열었습니다.');
    } catch (error) { setNotice(error instanceof Error ? error.message : '장면을 열 수 없습니다. 원래 저장 내용은 보존됩니다.'); }
  };
  return <div className={entered ? "anatomy-app" : "anatomy-app discovery-shell"}>
    <header className="anatomy-header"><a href="/anatomy" className="anatomy-brand"><span aria-hidden="true">M</span> Movement Anatomy Lab</a><a href="/">VO₂ 실험실 ↗</a></header>
    <main className="anatomy-main">
      {!entered ? <DiscoveryHome configured={configured} enter={()=>setEntered(true)} /> : <>
        <div className="anatomy-heading"><h1>종아리와 발목의 연결</h1><span className="anatomy-stage">정적 탐색 · 오른쪽 하지</span></div>
        <div className="anatomy-breadcrumb"><button onClick={() => setEntered(false)}>부위·운동 선택</button><span>/ 골반·하지 / 오른쪽 종아리·발목</span></div>
        <div className="anatomy-workspace">
          <aside className="anatomy-sidebar" aria-label="구조 탐색">
            <h2>구조 탐색</h2><label className="anatomy-search">구조 검색<input value={filter} onChange={e => setFilter(e.target.value)} placeholder="가자미근, tibia…" /></label>
            <fieldset><legend>표시층</legend>{(Object.entries(LAYERS) as [Layer, string][]).map(([id, name]) => <label key={id}><input type="checkbox" checked={layers.includes(id)} onChange={() => toggleLayer(id)} />{name}</label>)}</fieldset>
            <p className="anatomy-small">피부·연골·인대·신경·혈관은 포함하지 않습니다.</p>
            <div className="anatomy-structure-list" aria-label="구조 목록">{asset?.manifest.structures.filter(s => `${s.name.ko} ${s.name.en} ${s.id}`.toLowerCase().includes(filter.toLowerCase())).map(s => <button key={s.id} aria-pressed={selected === s.id} onClick={() => pick(s.id)}><span className={`anatomy-dot ${s.layer}`} /><span>{s.name.ko}<small>{s.name.en}</small></span></button>)}</div>
            {asset && !asset.manifest.structures.some(s => `${s.name.ko} ${s.name.en} ${s.id}`.toLowerCase().includes(filter.toLowerCase())) && <p>일치하는 구조가 없습니다.</p>}
          </aside>
          <section className="anatomy-center" aria-label="해부 장면">
            <div className="anatomy-toolbar"><div>{([['front', '정면'], ['back', '후면'], ['side', '측면'], ['fit', '전체 맞춤']] as const).map(([id, label]) => <button key={id} onClick={() => viewer.current?.view(id)}>{label}</button>)}</div><button disabled={!selected || !asset} aria-pressed={isolated} onClick={() => setIsolated(v => !v)}>선택 구조 격리</button><button onClick={restoreAll}>주변 구조 복원</button></div>
            {!asset ? <div className="anatomy-loading" role={loadError ? 'alert' : 'status'}><h2>{loadError || '해부 자산을 불러오는 중…'}</h2>{loadError && <button onClick={() => setAttempt(n => n + 1)}>자산 다시 시도</button>}</div> : <AnatomyViewer ref={viewer} asset={asset} selected={selected} layers={layers} isolated={isolated} onPick={pick} />}
            <div className="anatomy-selection"><span className="anatomy-dot selected" /><strong>{structure?.name.ko ?? '구조를 선택하세요'}</strong><span>강조색 = 선택한 구조 · 근활성도 아님</span></div>
            <div className="anatomy-motion-gate">
              <div><strong>서서 뒤꿈치 들기</strong><p>단계별 설명을 읽어도 이 정적 모델의 자세는 바뀌지 않습니다.</p></div>
              {configured
                ? <a className="anatomy-directory-link" href={`${studyPath}?view=exercise`}>운동 목록 열기 →</a>
                : <span className="anatomy-label">운동 장면 미연결</span>}
            </div>
            <div className="anatomy-scene-actions"><button disabled={!asset} onClick={save}>정적 장면 저장</button><button disabled={!asset} onClick={reopen}>저장 장면 다시 열기</button><button aria-expanded={comparison} onClick={() => setComparison(v => !v)}>뒤꿈치 들기 비교 안내</button></div>
            <p className="anatomy-status" role="status">{notice}</p>
            {comparison && <section className="anatomy-comparison">
              <h3>서 있을 때와 앉아 있을 때 무엇이 달라질까요?</h3>
              <p>무릎을 굽힌 정도와 함께 몸을 지지하는 방식과 부하도 달라집니다. 두 자세의 차이를 무릎 각도만으로 설명할 수는 없습니다.</p>
            </section>}
          </section>
          <aside className="anatomy-explanation" aria-label="구조와 생리 설명">
            <p className="anatomy-eyebrow">선택한 구조</p><h2>{structure?.name.ko ?? '구조 선택'}</h2><p className="anatomy-english">{structure?.name.en}</p>
            <p>{structure ? structureExplanation(structure) : '왼쪽 목록 또는 3D 표면에서 구조를 선택하세요.'}</p>
            {structure && <p className="anatomy-small">원본 {structure.id} · {structure.conceptId}<br />정적 표면 · 해부학 검수 전</p>}
            <hr /><h3>동작의 단계별 설명</h3><p className="anatomy-small">목표 동작의 일반 설명입니다. 정적 3D 모델은 아래 단계 선택으로 움직이지 않습니다.</p>
            <div className="anatomy-phases" role="group" aria-label="목표 동작 설명 단계">{PHASES.map((p, i) => <button key={p.id} aria-pressed={phase === i} onClick={() => setPhase(i)}>{p.name}</button>)}</div>
            <p data-testid="phase-explanation">{PHASES[phase].text}</p>
            <button ref={conceptButton} className="anatomy-concept-link" onClick={() => setConcept(true)}>왜 내려갈 때도 힘을 쓰나요? ↗</button>
            <details><summary>근거와 표현의 한계</summary><p>일반적인 구조와 생리 사실을 자체 문장으로 설명합니다. 실제 힘·근활성·근섬유 길이 또는 개인의 운동 적합성을 계산하지 않습니다.</p><ul>{REFERENCES.map(r => <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer">{r.label}</a></li>)}</ul><p>AI 에이전트의 근거 대조를 수행했습니다. 사람 전문가의 해부학·동작 검수와 사용자 연구는 수행하지 않았습니다.</p></details>
          </aside>
        </div>
      </>}
      {entered && <footer className="anatomy-footer"><p>BodyParts3D © ライフサイエンス統合データベースセンター licensed under CC表示 4.0 国際</p><p><a href="https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README.html" target="_blank" rel="noreferrer">원본·권리</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · Release 4.0의 축소 OBJ를 웹용으로 변환. 원본 좌표·삼각형 보존, 표시용 법선·색상 추가. <a href="/anatomy/manifest.json" target="_blank" rel="noreferrer">자산 목록과 버전</a></p></footer>}
    </main>
    {concept && <dialog ref={conceptDialog} className="anatomy-concept-overlay" aria-labelledby="concept-title" onCancel={e => { e.preventDefault(); setConcept(false); conceptButton.current?.focus(); }}><section className="anatomy-concept">
      <p className="anatomy-eyebrow">생리 개념 · 독립적인 설명 도식</p><h2 id="concept-title" tabIndex={-1} ref={conceptHeading}>힘을 내는 것과 짧아지는 것은 다릅니다</h2>
      <p>근육은 짧아지거나, 길이가 거의 유지되거나, 길어지는 조건에서도 힘을 낼 수 있습니다. 천천히 뒤꿈치를 내릴 때도 발바닥굽힘근이 하강을 제어하는 데 관여할 수 있습니다.</p>
      <svg viewBox="0 0 640 175" role="img" aria-label="힘을 내는 동안 근육 길이가 짧아짐, 유지됨, 길어짐의 세 조건을 나란히 보여주는 개념 도식"><g fill="#e4efea" stroke="#237b6b" strokeWidth="2"><rect x="48" y="45" width="100" height="48" rx="20" /><rect x="242" y="45" width="140" height="48" rx="20" /><rect x="438" y="45" width="180" height="48" rx="20" /></g><g textAnchor="middle" fill="#264d43" fontSize="15"><text x="98" y="127">짧아지는 조건</text><text x="312" y="127">유지되는 조건</text><text x="528" y="127">길어지는 조건</text></g></svg>
      <p>이 도형은 실제 근육 형태나 특정 운동 프레임을 재현하지 않습니다. 근육–힘줄 단위의 길이와 내부 근섬유 길이는 같지 않을 수 있으며, 실제 건 변형률·칼슘·ATP 상태도 계산하지 않습니다.</p>
      <p className="anatomy-small">현재 선택한 설명: {PHASES[phase].name}. 3D 장면과 개념 도식은 서로 다른 표현입니다.</p>
      <button autoFocus onClick={() => { setConcept(false); conceptButton.current?.focus(); }}>같은 해부 장면으로 돌아가기</button>
    </section></dialog>}
  </div>;
}
