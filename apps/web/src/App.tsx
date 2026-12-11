import { useEffect, useState } from 'react';
import { Chart, conditionName } from './Chart';
import { ScenarioForm } from './ScenarioForm';
import { ResultsTable } from './ResultsTable';
import { useLab } from './useLab';
import type { SimulationResult } from './types';

const lessons = [
  { title: '목표가 바뀌는 순간', label: '목표 변화', text: '가상 부하가 바뀌면 목표선은 즉시 이동합니다. 계산된 산소섭취량은 전환 직전 값에서 연속적으로 이어집니다.' },
  { title: '반응에는 시간이 필요합니다', label: '반응 지연', text: '이 모형의 계산값은 일정한 목표에 점차 가까워집니다. 목표선과 반응선의 차이는 모형의 지연을 보여 주며, 실제 에너지 비율을 뜻하지 않습니다.' },
  { title: '시간상수로 곡선 읽기', label: '시간상수', text: '한 구간에서 시간상수 τ만큼 지나면 시작값과 고정 목표 사이 차이의 약 63.2%가 변합니다. 90% 변화의 이론적 시간과 실제 관찰 구간 내 도달 여부는 아래에서 구분합니다.' },
  { title: '중단한 순간부터 이어지는 회복', label: '회복', text: '부하가 내려가면 그 순간의 계산값에서 낮은 목표를 향해 움직입니다. 하강 시간상수는 상승 시간상수와 별도로 설정합니다. 이 곡선으로 실제 회복 완료나 EPOC 총량을 판정하지 않습니다.' },
  { title: '모형이 설명하는 범위', label: '모델의 한계', text: '이것은 교육용 1차 지수 반응 모형입니다. 초기 Phase I, 시간 지연, slow component, 조직별 기전은 포함하지 않습니다. 시간상수는 체력 점수가 아니며, 실제 사람의 VO₂max나 훈련 효과를 추정하지 않습니다.' },
];

function download(result: SimulationResult) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `vo2-${result.result_id.slice(0, 16)}.json`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 0);
}
function Metrics({ result }: { result: SimulationResult }) {
  return <details className="metrics-panel" open><summary>구간별 반응 시간 <span>이론값과 관찰 여부</span></summary><div className="metric-grid">{result.results.map((r, i) => <div key={r.scenario_id}><h3>{conditionName(i)}</h3>{r.segments.map((s, n) => <article className="segment" key={n}><h4>{s.start_s}–{s.end_s} s <span>목표 {s.target_l_min.toFixed(2)} L/min</span></h4>{s.reason === 'NO_TRANSITION' ? <p className="helper">변화 없음 · 반응 시간 해당 없음</p> : <dl><div><dt>63.2% 변화</dt><dd>{s.t63_s?.toFixed(2)} s <small>{s.reached63 ? '구간 내 도달' : '구간 내 미도달'}</small></dd></div><div><dt>90% 변화</dt><dd>{s.t90_s?.toFixed(2)} s <small>{s.reached90 ? '구간 내 도달' : '구간 내 미도달'}</small></dd></div></dl>}</article>)}</div>)}</div></details>;
}

export default function App() {
  const lab = useLab();
  const [mode, setMode] = useState<'explain' | 'experiment'>('explain');
  const [lesson, setLesson] = useState(0);
  const [time, setTime] = useState(90);
  useEffect(() => {
    if (lab.result) setTime(t => Math.min(t, Math.max(...lab.result!.canonical_input.scenarios.map(s => s.duration_s))));
  }, [lab.result]);
  const chooseLesson = (index: number) => {
    setLesson(index);
    const segments = lab.result?.results[0].segments;
    if (!segments) return;
    const rising = segments.find(s => s.target_l_min > s.initial_l_min);
    const falling = segments.find(s => s.target_l_min < s.initial_l_min);
    const focus = index === 0 ? rising?.start_s : index === 1 || index === 2 ? rising && Math.min(rising.end_s, rising.start_s + (rising.tau_s ?? 0)) : index === 3 ? falling?.start_s : undefined;
    if (focus !== undefined) setTime(focus);
  };
  return <>
    <header className="site-header"><a className="brand" href="#main"><span className="brand-mark" aria-hidden="true">A<span>↗</span></span><span>운동생리학 랩<small>PHYSIOLOGY LAB</small></span></a><span className="header-note"><i /> 오프라인 가상 실험실</span></header>
    <main id="main">
      <section className="hero"><div><p className="eyebrow">EXPERIMENT 01 <span>산소섭취 반응</span></p><h1>운동은 시작됐는데,<br />산소섭취는 왜 천천히 변할까?</h1><p className="hero-description">목표의 변화와 몸의 반응 사이. 가상 조건을 바꾸며<br className="desktop-break" /> 산소섭취의 시간 흐름을 살펴보세요.</p></div><div className="hero-aside"><span>한 현상, 두 가지 관점</span><strong>이해하고<br /><em>실험하세요.</em></strong><span>교육용 가상 모델 · 실제 측정값 아님</span></div></section>
      <nav className="mode-nav" aria-label="보기 모드"><button className={mode === 'explain' ? 'active' : ''} aria-pressed={mode === 'explain'} onClick={() => setMode('explain')}><span>01</span> 설명 보기</button><button className={mode === 'experiment' ? 'active' : ''} aria-pressed={mode === 'experiment'} onClick={() => setMode('experiment')}><span>02</span> 직접 실험</button><p>같은 조건, 같은 계산 결과</p></nav>
      <div className="lab-layout">
        <aside className="controls">
          {mode === 'explain' ? <section className="lesson-panel"><p className="eyebrow">READ THE RESPONSE</p><h2>곡선을 따라<br />이해하기</h2><nav aria-label="설명 단계" className="lesson-nav">{lessons.map((item, i) => <button key={item.label} className={lesson === i ? 'active' : ''} aria-pressed={lesson === i} onClick={() => chooseLesson(i)}><span>0{i + 1}</span>{item.label}<span className="arrow">↗</span></button>)}</nav><div className="lesson-copy"><span className="lesson-number">0{lesson + 1}</span><h3>{lessons[lesson].title}</h3><p>{lessons[lesson].text}</p></div><button className="primary-button" onClick={() => setMode('experiment')}>이 조건으로 직접 바꿔보기 <span>→</span></button></section> : <form onSubmit={e => { e.preventDefault(); void lab.run(); }}><div className="panel-heading"><p className="eyebrow">YOUR EXPERIMENT</p><h2>가상 조건 설정</h2><p className="helper">지원 범위는 소프트웨어의 범위이며 인체의 정상 범위가 아닙니다.</p></div>{lab.scenarios.map((scenario, i) => <ScenarioForm key={scenario.id} scenario={scenario} index={i} onChange={next => lab.edit(lab.scenarios.map((s, n) => n === i ? next : s))} onRemove={i === 1 ? () => lab.edit(lab.scenarios.slice(0, 1)) : undefined} />)}{lab.scenarios.length === 1 && <button type="button" className="secondary-button add-condition" onClick={() => lab.edit([...lab.scenarios, { ...structuredClone(lab.scenarios[0]), id: 'comparison', tau_on_s: 60 }])}>+ 비교 조건 추가 <small>상승 τ = 60 s로 시작</small></button>}<button className="primary-button" type="submit">{lab.status === 'running' ? '새 조건으로 다시 계산' : '시뮬레이션 실행'} <span>→</span></button><p className="helper form-note">입력을 바꾼 후 실행하면 새 결과가 표시됩니다.</p></form>}
        </aside>
        <section className="results" aria-label="시뮬레이션 결과">
          <div className="result-heading"><div><p className="eyebrow">OBSERVATION</p><h2>산소섭취 반응</h2></div><span className="model-badge">교육용 가상 모델</span></div>
          <div className={`run-status ${lab.stale ? 'stale' : ''}`} role="status">{lab.status === 'running' ? '계산 중…' : lab.stale ? '이전 실행 결과 · 현재 설정의 새 계산은 완료되지 않았습니다.' : lab.result ? '현재 설정의 계산 결과' : '계산 결과를 준비합니다.'}{lab.status === 'running' && <button className="text-button" onClick={lab.cancel}>계산 취소</button>}</div>
          {lab.error && <div className="error" role="alert"><p>{lab.error}</p><button onClick={() => void lab.run()}>다시 실행</button></div>}
          {lab.result ? <>
            <Chart result={lab.result} time={time} onTime={setTime} />
            <div className="result-actions"><button className="text-button" onClick={() => setMode(mode === 'explain' ? 'experiment' : 'explain')}>{mode === 'explain' ? '직접 실험으로 이동' : '이 결과가 나온 이유'} <span>↗</span></button><button className="text-button" onClick={() => download(lab.result!)}>실행 결과·설정 JSON 저장 ↓</button></div>
            <details className="executed-settings"><summary>실행된 설정 확인 <span>초안과 구분</span></summary>{lab.result.canonical_input.scenarios.map((s, i) => <p key={s.id}><b>{conditionName(i)}</b> · 기준 {s.baseline_l_min} L/min · 증가량 {s.amplitude_l_min} L/min · 상승 τ {s.tau_on_s} s · 하강 τ {s.tau_off_s} s · 관찰 {s.duration_s} s · 표본 {s.sample_interval_s} s<br />전환: {s.events.map(e => `${e.at_s} s → ${e.load}`).join(' / ')}</p>)}</details>
            {lab.result.normalizations.length > 0 && <p className="normalization" role="note">같은 부하가 연속된 전환 {lab.result.normalizations.length}개를 정규화했습니다. 내보낸 설정에서 확인할 수 있습니다.</p>}
            <Metrics result={lab.result} />
            <ResultsTable key={lab.result.result_id} result={lab.result} />
            <details className="sources-panel"><summary>모형의 가정과 출처 <span>해석할 수 있는 범위</span></summary><ul>{lab.result.model_assumptions.map(note => <li key={note}>{note}</li>)}</ul><p>기본값은 교육 예시의 설계값입니다. 실제 인체 예측력, 학습 효과, 임상적 타당성은 검증하지 않았습니다.</p><ul>{lab.result.sources.map(source => <li key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a><small>확인일 {source.accessed} · {source.rights}</small></li>)}</ul></details>
            <p className="result-id">모형 {lab.result.model_id} · v{lab.result.model_version}<br /><span data-testid="result-id">결과 ID {lab.result.result_id}</span></p>
          </> : <div className="empty-state"><span aria-hidden="true">↝</span><p>로컬 계산 API의 결과가<br />이곳에 표시됩니다.</p><small>외부 LLM API나 개인 측정 자료가 필요하지 않습니다.</small></div>}
        </section>
      </div>
      <footer><span>PHYSIOLOGY LAB / 01</span><p>가상 조건에서 모형의 성질을 관찰하는 공간입니다.<br />개인의 체력·VO₂max·운동 효과를 추정하지 않습니다.</p><span>시간 s · 산소섭취량 L/min</span></footer>
    </main>
  </>;
}
