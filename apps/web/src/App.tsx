import { LicenseLink } from './LicenseLink';
import { useEffect, useRef, useState } from 'react';
import { Activity, BookOpen, Check, Download, FlaskConical, Info, Play, Plus, SlidersHorizontal, Square } from 'lucide-react';
import { Chart, conditionName } from './Chart';
import { ResultInsights } from './ResultInsights';
import { AssistantPanel } from './AssistantPanel';
import { ScenarioForm } from './ScenarioForm';
import { ResultsTable } from './ResultsTable';
import { useLab } from './useLab';
import { PRESETS } from './presets';
import { experimentRecord } from './experimentRecord';
import type { SimulationResult } from './types';

const lessons = [
  { compact: '목표 변경', title: '목표와 반응 구분하기', label: '목표가 바뀌는 순간', short: '점선은 목표, 실선은 계산된 반응입니다.' },
  { compact: '시간상수', title: '시간상수로 곡선 읽기', label: '얼마나 빠르게 변할까?', short: 'τ는 목표에 가까워지는 속도를 정합니다.' },
  { compact: '부하 중단', title: '중단 지점에서 이어지는 반응', label: '부하를 낮추면', short: '그 순간의 계산값에서 다음 구간이 시작됩니다.' },
  { compact: '모형의 한계', title: '모형이 설명하는 범위', label: '어디까지 해석할 수 있을까?', short: '가상 곡선과 실제 인체 반응을 구분합니다.' },
];

function download(result: SimulationResult, time: number, stale: boolean) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', experimentRecord(result, time, stale)], { type: 'text/plain;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = '산소섭취-실험기록.txt';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function conceptFocus(result: SimulationResult, scenarioId: string, lesson: number) {
  const index = result.canonical_input.scenarios.findIndex(s => s.id === scenarioId);
  if (index < 0) return null;
  const segments = result.results[index].segments;
  const transition = lesson === 2
    ? segments.find(segment => segment.target_l_min < segment.initial_l_min)
    : segments.find(segment => segment.reason !== 'NO_TRANSITION');
  if (!transition || lesson === 3) return null;
  const focus = lesson === 1
    ? Math.min(transition.end_s, transition.start_s + (transition.t63_s ?? 0))
    : transition.start_s;
  return { index, segment: transition, focus };
}

function ConceptExplanation({ result, scenarioId, lesson, time, onTime }: { result: SimulationResult; scenarioId: string; lesson: number; time: number; onTime: (time: number) => void }) {
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 650);
  useEffect(() => {
    const resize = () => setCompact(window.innerWidth <= 650);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const concept = conceptFocus(result, scenarioId, lesson);
  const executedIndex = result.canonical_input.scenarios.findIndex(s => s.id === scenarioId);
  let text = '현재 실행에는 이 개념을 살펴볼 변화 구간이 없습니다.';
  if (executedIndex < 0) text = '이 조건은 아직 실행하지 않았습니다. 실행 후 해당 결과에서 개념의 초점을 확인할 수 있습니다.';
  else if (lesson === 3) text = 'Phase I, 시간 지연, slow component와 조직별 기전은 포함하지 않습니다. 시간상수는 체력 점수가 아니며 개인의 VO₂max·에너지 비율을 추정하지 않습니다.';
  else if (concept) {
    const segment = concept.segment;
    if (lesson === 0) text = `${segment.start_s}초에 목표가 ${segment.target_l_min.toFixed(3)} L/min으로 바뀌어도 반응은 직전 값 ${segment.initial_l_min.toFixed(3)} L/min에서 이어집니다.`;
    else if (lesson === 1) text = `${segment.initial_l_min.toFixed(3)} → ${segment.target_l_min.toFixed(3)} L/min 변화의 63.2%에 도달하는 이론적 경과시간은 ${segment.t63_s}초입니다. ${segment.reached63 ? '이 구간 안에서 도달합니다.' : '다음 전환까지 도달하지 못합니다.'}`;
    else text = `${segment.start_s}초의 ${segment.initial_l_min.toFixed(3)} L/min에서 낮은 목표 ${segment.target_l_min.toFixed(3)} L/min으로 이어집니다. 하강 시간상수는 ${segment.tau_s}초이며 실제 회복 완료를 뜻하지 않습니다.`;
  }
  return <section className="concept-explanation" aria-label="개념 설명"><details open={!compact}><summary><h3>개념 설명 <span>{executedIndex >= 0 ? conditionName(executedIndex) : '미실행 조건'}</span></h3></summary><p>{text}</p>{concept && <p className="concept-timing">시작 {concept.segment.start_s} s · 경과 {concept.focus - concept.segment.start_s} s<br /><b>개념 초점 {concept.focus} s</b> · 현재 선택 {time} s</p>}</details>{concept && <button type="button" className="concept-focus-button" onClick={() => onTime(concept.focus)}>개념 초점 {concept.focus} s로 이동</button>}</section>;
}

function Metrics({ result }: { result: SimulationResult }) {
  return <details className="metrics-panel"><summary>구간별 반응 시간 <span>이론값과 관찰 여부</span></summary><p className="details-note">시작값과 고정 목표 사이 변화량의 63.2%·90%에 도달하는 이론적 경과시간입니다. 다음 부하 전환까지 도달했는지 함께 표시합니다.</p><div className="table-scroll"><table><caption>조건별 구간 지표 · 시간 s</caption><thead><tr><th scope="col">조건</th><th scope="col">구간 (s)</th><th scope="col">63.2% 변화</th><th scope="col">90% 변화</th></tr></thead><tbody>{result.results.flatMap((r, i) => r.segments.map((s, n) => <tr key={`${r.scenario_id}-${n}`}><th scope="row">{conditionName(i)}</th><td>{s.start_s}–{s.end_s}</td>{s.reason === 'NO_TRANSITION' ? <td colSpan={2} className="no-transition">변화 없음 · 해당 없음</td> : <><td><b>{s.t63_s?.toFixed(2)} s</b><small>{s.reached63 ? '구간 내 도달' : '구간 내 미도달'}</small></td><td><b>{s.t90_s?.toFixed(2)} s</b><small>{s.reached90 ? '구간 내 도달' : '구간 내 미도달'}</small></td></>}</tr>))}</tbody></table></div></details>;
}

export default function App() {
  const lab = useLab();
  const [mode, setMode] = useState<'explain' | 'experiment'>('explain');
  const [lesson, setLesson] = useState(0);
  const [activeCondition, setActiveCondition] = useState(0);
  const [mobileEditorOpen, setMobileEditorOpen] = useState(false);
  const [time, setTime] = useState(90);
  const [loadedPresetId, setLoadedPresetId] = useState('baseline');
  const assistantRef = useRef<HTMLDetailsElement>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const [resultVisit, setResultVisit] = useState(0);
  useEffect(() => {
    if (resultVisit === 0) return;
    resultHeadingRef.current?.focus({ preventScroll: true });
    resultHeadingRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [resultVisit]);
  const returnToAssistant = () => {
    lab.clearAssistant();
    if (assistantRef.current) assistantRef.current.open = true;
    requestAnimationFrame(() => {
      assistantRef.current?.querySelector('textarea')?.focus({ preventScroll: true });
      assistantRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  };
  useEffect(() => {
    if (lab.result) setTime(t => Math.min(t, Math.max(...lab.result!.canonical_input.scenarios.map(s => s.duration_s))));
  }, [lab.result]);
  const chooseLesson = (index: number) => {
    setLesson(index);
    if (!lab.result) return;
    const scenarioId = lab.scenarios[Math.min(activeCondition, lab.scenarios.length - 1)].id;
    const concept = conceptFocus(lab.result, scenarioId, index);
    if (concept) setTime(concept.focus);
  };
  const visibleCondition = Math.min(activeCondition, lab.scenarios.length - 1);
  const currentScenario = lab.scenarios[visibleCondition];
  const addComparison = () => {
    lab.edit([...lab.scenarios, { ...structuredClone(lab.scenarios[0]), id: 'comparison', tau_on_s: 60 }]);
    setActiveCondition(1);
  };
  return <>
    <header className="site-header"><a className="brand" href="#main"><Activity size={22} strokeWidth={2.3} aria-hidden="true" /><span>운동생리학 랩</span></a><span className="header-divider" /><span className="module-name">산소섭취 반응</span><span className="header-note"><span /> 가상 실험실</span></header>
    <main id="main">
      <section className="page-heading"><div><h1>산소섭취 반응</h1><p>부하가 바뀔 때, 목표와 반응 사이의 시간 차이를 살펴보세요.</p></div><span className="model-badge"><FlaskConical size={15} aria-hidden="true" /> 교육용 가상 모델</span></section>
      <section className="preset-bar" aria-label="예제 불러오기"><div className="preset-label"><b>예제 불러오기</b><span>조건을 교체하고 바로 계산합니다.</span></div><div className="preset-options">{PRESETS.map(preset => <button key={preset.id} aria-label={`예제 불러오기: ${preset.title}`} aria-pressed={JSON.stringify(lab.scenarios) === JSON.stringify(preset.scenarios)} onClick={() => { setActiveCondition(0); setLoadedPresetId(preset.id); void lab.applyPreset(preset.scenarios); }}><strong>{preset.title}</strong></button>)}</div><p className="loaded-preset-description"><b>불러온 예제:</b> {PRESETS.find(preset => preset.id === loadedPresetId)?.description}</p></section>
      <div className="lab-layout">
        <aside className={`controls ${mobileEditorOpen ? 'editor-open' : ''}`} aria-label="설명과 실험 조건">
          <nav className="mode-nav" aria-label="보기 모드"><button aria-label="01 설명 보기" className={mode === 'explain' ? 'active' : ''} aria-pressed={mode === 'explain'} onClick={() => setMode('explain')}><BookOpen size={15} aria-hidden="true" />설명 보기</button><button aria-label="02 직접 실험" className={mode === 'experiment' ? 'active' : ''} aria-pressed={mode === 'experiment'} onClick={() => setMode('experiment')}><SlidersHorizontal size={15} aria-hidden="true" />직접 실험</button></nav>
          <AssistantPanel lab={lab} panelRef={assistantRef} onApplied={index => {
            setActiveCondition(index); setMode('experiment'); setMobileEditorOpen(false);
            if (window.matchMedia('(max-width: 650px)').matches) {
              if (assistantRef.current) assistantRef.current.open = false;
              setResultVisit(visit => visit + 1);
            }
          }} />
          {mode === 'explain' ? <section className="lesson-panel"><div className="panel-heading"><h2>곡선 읽는 순서</h2><p>단계를 선택하면 그래프의 시점이 이동합니다.</p></div><nav aria-label="설명 단계" className="lesson-nav">{lessons.map((item, i) => <button key={item.label} className={lesson === i ? 'active' : ''} aria-pressed={lesson === i} onClick={() => chooseLesson(i)}><span className="step-number">{i + 1}</span><span><b><span className="desktop-lesson-label">{item.label}</span><span className="mobile-lesson-label">{item.compact}</span></b><small>{item.short}</small></span></button>)}</nav>{lab.result && <ConceptExplanation result={lab.result} scenarioId={currentScenario.id} lesson={lesson} time={time} onTime={setTime} />}<button className="primary-button" onClick={() => { setMode('experiment'); setMobileEditorOpen(true); }}><SlidersHorizontal size={15} aria-hidden="true" /> 이 조건으로 직접 바꿔보기</button></section>  : <><button className="mobile-editor-toggle" aria-expanded={mobileEditorOpen} aria-controls="experiment-editor" onClick={() => setMobileEditorOpen(open => !open)}><SlidersHorizontal size={15} aria-hidden="true" />{mobileEditorOpen ? '조건 편집 닫기' : '조건 편집 열기'}<span>{lab.scenarios.length}개 조건</span></button><form id="experiment-editor" className="experiment-form" onSubmit={e => { e.preventDefault(); setMobileEditorOpen(false); void lab.run(); }}><div className="run-controls"><button className="primary-button" aria-label="시뮬레이션 실행" type="submit"><Play size={15} fill="currentColor" aria-hidden="true" />{lab.status === 'running' ? '새 조건으로 다시 계산' : '시뮬레이션 실행'}</button><p>입력을 바꾼 후 실행하세요.</p></div><div className="condition-tabs" role="tablist" aria-label="편집할 조건">{lab.scenarios.map((scenario, i) => <button key={scenario.id} type="button" role="tab" aria-selected={visibleCondition === i} aria-controls="scenario-editor" id={`condition-tab-${i}`} className={`condition-${i} ${visibleCondition === i ? 'active' : ''}`} onClick={() => setActiveCondition(i)}><span className="condition-dot" />{conditionName(i)}</button>)}{lab.scenarios.length === 1 && <button type="button" className="add-condition" aria-label="비교 조건 추가" onClick={addComparison}><Plus size={14} aria-hidden="true" /> 비교 추가</button>}</div><div id="scenario-editor" role="tabpanel" aria-labelledby={`condition-tab-${visibleCondition}`}><ScenarioForm key={currentScenario.id} scenario={currentScenario} index={visibleCondition} onChange={next => lab.edit(lab.scenarios.map((s, n) => n === visibleCondition ? next : s))} onRemove={visibleCondition === 1 ? () => { lab.edit(lab.scenarios.slice(0, 1)); setActiveCondition(0); } : undefined} /></div><p className="scope-note">수치 범위는 소프트웨어 지원 범위입니다.<br />인체의 정상 범위를 뜻하지 않습니다.</p></form></>}
        </aside>
        <section className="results" aria-label="시뮬레이션 결과">
          <div className="result-heading"><div><h2 id="result-graph" ref={resultHeadingRef} tabIndex={-1}>계산 결과</h2></div><button className="export-button" aria-label="실험 기록 저장" disabled={!lab.result} onClick={() => { if (lab.result) download(lab.result, time, lab.stale); }}><Download size={16} aria-hidden="true" /><span>실험 기록 저장</span></button></div>
          <nav className="mobile-result-actions" aria-label="결과 탐색">{lab.result && <a href="#result-insights">수치·해석 보기 ↓</a>}<button className="text-button" disabled={lab.status === 'running'} onClick={returnToAssistant}>조수로 조건 바꾸기</button></nav>
          <div className={`run-status ${lab.stale ? 'stale' : ''}`} role="status">{lab.status === 'running' ? <><span className="status-dot" />계산 중…</> : lab.stale ? <><Info size={14} aria-hidden="true" />이전 실행 결과 · 현재 설정의 새 계산은 완료되지 않았습니다.</> : lab.result ? <><Check size={14} aria-hidden="true" />현재 설정의 계산 결과</> : '계산 결과를 준비합니다.'}{lab.status === 'running' && <button className="text-button" onClick={lab.cancel}><Square size={12} aria-hidden="true" />계산 취소</button>}</div>
          {lab.error && <div className="error" role="alert"><p>{lab.error}</p><button onClick={() => void lab.run()}>다시 실행</button></div>}
          {lab.result ? <><Chart result={lab.result} time={time} onTime={setTime} stale={lab.stale} activeScenarioId={currentScenario.id} insights={<ResultInsights result={lab.result} time={time} activeIndex={visibleCondition} activeScenarioId={currentScenario.id} stale={lab.stale} />} />{mode === 'experiment' && <button className="explain-link text-button" aria-label="이 결과가 나온 이유" onClick={() => setMode('explain')}><BookOpen size={14} aria-hidden="true" />이 결과가 나온 이유</button>}
            <div className="result-details"><Metrics result={lab.result} /><ResultsTable key={lab.result.result_id} result={lab.result} />
              <details className="executed-settings"><summary>실행된 설정 확인 <span>현재 초안과 구분</span></summary>{lab.result.canonical_input.scenarios.map((s, i) => <p key={s.id}><b>{conditionName(i)}</b> · 기준 {s.baseline_l_min} L/min · 증가량 {s.amplitude_l_min} L/min · 상승 τ {s.tau_on_s} s · 하강 τ {s.tau_off_s} s · 관찰 {s.duration_s} s · 표본 {s.sample_interval_s} s<br />전환: {s.events.map(e => `${e.at_s} s → ${e.load}`).join(' / ')}</p>)}</details>
              {lab.result.normalizations.length > 0 && <p className="normalization" role="note">같은 부하가 이어지는 구간은 하나로 묶었습니다. 계산 결과는 같습니다.</p>}
              <details className="sources-panel"><summary>모형의 가정과 출처 <span>해석할 수 있는 범위</span></summary><ul>{lab.result.model_assumptions.map(note => <li key={note}>{note}</li>)}</ul><p>기본값은 교육 예시의 설계값입니다. 실제 인체 예측력, 학습 효과, 임상적 타당성은 검증하지 않았습니다.</p><ul>{lab.result.sources.map(source => <li key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a><small>확인일 {source.accessed} · {source.rights}</small></li>)}</ul></details>
            </div></> : <div className="empty-state"><Activity size={34} strokeWidth={1.3} aria-hidden="true" /><p>기본 실험을 준비하고 있습니다.</p><span>조건을 바꾸며 산소섭취 반응을 비교해 보세요.</span></div>}
        </section>
      </div>
      <footer><span>가상 모형의 성질을 관찰하는 교육용 실험실</span><span>개인의 체력·VO₂max·운동 효과를 추정하지 않습니다.</span><LicenseLink /></footer>
    </main>
  </>;
}
