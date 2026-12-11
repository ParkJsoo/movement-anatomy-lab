import { compareResults, describeSelection, selectResult } from './insights';
import type { SimulationResult } from './types';

interface Props {
  result: SimulationResult;
  time: number;
  activeIndex: number;
  activeScenarioId: string;
  stale: boolean;
}

export function ResultInsights({ result, time, activeIndex, activeScenarioId, stale }: Props) {
  const comparison = compareResults(result, time);
  const hasExecutedSelection = result.canonical_input.scenarios.some(s => s.id === activeScenarioId);
  const executedIndex = result.canonical_input.scenarios.findIndex(s => s.id === activeScenarioId);
  const active = hasExecutedSelection ? selectResult(result, time, executedIndex) : null;
  const shownDifferences = comparison.differences.slice(0, 2);
  const delta = comparison.delta === null ? null : Math.abs(comparison.delta) < 0.00005 ? 0 : comparison.delta;
  return <section id="result-insights" tabIndex={-1} className="result-insights" aria-label="실행 조건과 선택 표본">
    <a className="mobile-graph-return" href="#result-graph">그래프로 돌아가기 ↑</a>
    <div className="executed-comparison">
      <div className="comparison-heading"><b>{stale ? '이전 실행 조건' : '실행 조건'}</b>{comparison.differences.length > 0 && <span>{comparison.differences.length}개 항목 차이</span>}</div>
      {result.results.length === 2 ? <>
        <div className="condition-differences">{shownDifferences.map(difference => <p key={difference.key}><span>{difference.label}</span><b className="condition-a">A {difference.a}</b><b className="condition-b">B {difference.b}</b></p>)}{comparison.differences.length === 0 && <p>두 조건의 입력이 같습니다.</p>}</div>
        {comparison.differences.length > 2 && <details className="more-differences"><summary>나머지 {comparison.differences.length - 2}개 차이 확인</summary>{comparison.differences.slice(2).map(difference => <p key={difference.key}>{difference.label}: A {difference.a} / B {difference.b}</p>)}</details>}
        {comparison.sharedLabels.length > 0 && <p className="shared-conditions">같은 조건: {comparison.sharedLabels.join(' · ')}</p>}
      </> : <p className="single-conditions">상승 τ <b>{result.canonical_input.scenarios[0].tau_on_s} s</b><span>하강 τ <b>{result.canonical_input.scenarios[0].tau_off_s} s</b></span></p>}
    </div>
    <table className="selection-table"><caption className="sr-only">선택 시점에 가장 가까운 실제 계산 표본</caption><thead><tr><th scope="col">조건</th><th scope="col">계산값 <span>L/min</span></th><th scope="col">목표값 <span>L/min</span></th><th scope="col">표본 <span>s</span></th></tr></thead><tbody>{result.results.map((row, index) => {
      const selected = selectResult(result, time, index);
      return <tr key={row.scenario_id} className={`condition-${index} ${activeScenarioId === row.scenario_id ? 'selected-condition' : ''}`}><th scope="row"><span className="condition-dot" />{index === 0 ? 'A' : 'B'}</th><td><strong>{selected.point.vo2_l_min.toFixed(4)}</strong></td><td>{selected.point.target_l_min.toFixed(4)}</td><td>{selected.point.time_s}{selected.outside && <small>종료 표본</small>}</td></tr>;
    })}</tbody></table>
    {delta !== null && <p className="sample-difference">같은 표본 {comparison.sampleTime} s <span>B − A <b>{delta.toFixed(4)} L/min</b></span></p>}
    <section className="current-interpretation" aria-label="현재 결과 해석">
      <h3>현재 표본 해석 <span>{stale ? '이전 실행 기준' : '실행 결과 기준'} · 조건 {activeIndex === 0 ? 'A' : 'B'}{active ? ` · 표본 ${active.point.time_s} s` : ' · 미실행'}</span></h3>
      {!active ? <p>조건 {activeIndex === 0 ? 'A' : 'B'}는 아직 실행하지 않았습니다. 현재 편집 조건의 해석은 시뮬레이션 실행 후 표시합니다.</p> : <>
        <p>{result.results.length === 2 ? comparison.message : describeSelection(active)}</p>
        {result.results.length === 2 && <p className="active-sample-description">{describeSelection(active)}</p>}
      </>}
    </section>
  </section>;
}
