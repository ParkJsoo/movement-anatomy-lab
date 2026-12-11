import type { Point, SimulationResult } from './types';

export const conditionName = (index: number) => index === 0 ? '조건 A' : '조건 B';
export function nearest(series: Point[], time: number) {
  return series.reduce((best, point) => Math.abs(point.time_s - time) < Math.abs(best.time_s - time) ? point : best, series[0]);
}
export function Chart({ result, time, onTime }: { result: SimulationResult; time: number; onTime: (time: number) => void }) {
  const maxTime = Math.max(...result.canonical_input.scenarios.map(s => s.duration_s));
  const peak = result.results.reduce((max, r) => r.series.reduce((m, p) => Math.max(m, p.target_l_min, p.vo2_l_min), max), 0.5);
  const top = Math.ceil(peak * 1.15 * 10) / 10;
  const x = (v: number) => 60 + v / maxTime * 760;
  const y = (v: number) => 292 - v / top * 245;
  const path = (series: Point[], target: boolean) => series.map((p, i) => {
    if (i === 0) return `M ${x(p.time_s)} ${y(target ? p.target_l_min : p.vo2_l_min)}`;
    return target ? `H ${x(p.time_s)} V ${y(p.target_l_min)}` : `L ${x(p.time_s)} ${y(p.vo2_l_min)}`;
  }).join(' ');
  return <>
    <div className="legend" aria-label="그래프 범례">
      {result.results.map((r, i) => <span key={r.scenario_id} className={`legend-pair condition-${i}`}><b>{conditionName(i)}</b><span className="line-key response" /> 계산값 <span className="line-key target" /> 목표값</span>)}
    </div>
    <svg className="chart" viewBox="0 0 860 340" role="img" aria-labelledby="chart-title" aria-describedby="chart-desc">
      <title id="chart-title">시간에 따른 산소섭취 목표값과 계산값</title>
      <desc id="chart-desc">가로축 시간(초), 세로축 산소섭취량(L/min). 조건 A 계산값은 실선, 조건 B는 긴 파선이며 목표값은 점선입니다. 모든 값은 아래 수치 표에서 확인할 수 있습니다.</desc>
      {[0, 1, 2, 3, 4].map(i => <g key={i}><line className="grid-line" x1="60" x2="820" y1={y(top * i / 4)} y2={y(top * i / 4)} /><text x="49" y={y(top * i / 4) + 4} textAnchor="end">{(top * i / 4).toFixed(2)}</text></g>)}
      {[0, 1, 2, 3, 4, 5, 6].map(i => <g key={i}><text x={x(maxTime * i / 6)} y="315" textAnchor="middle">{(maxTime * i / 6).toFixed(0)}</text></g>)}
      <text x="60" y="21" className="axis-title">산소섭취량 (L/min)</text><text x="820" y="337" textAnchor="end" className="axis-title">시간 (s)</text>
      {result.results.map((r, i) => <g key={r.scenario_id} className={`condition-${i}`}><path d={path(r.series, true)} className="curve target" /><path d={path(r.series, false)} className="curve response" /></g>)}
      <line x1={x(time)} x2={x(time)} y1="38" y2="292" className="cursor-line" />
      {result.results.map((r, i) => { const point = nearest(r.series, time); return <circle key={r.scenario_id} cx={x(point.time_s)} cy={y(point.vo2_l_min)} r="5" className={`point condition-${i}`} />; })}
    </svg>
    <div className="time-control"><label htmlFor="time-slider">살펴볼 시점</label><span><input aria-label="시점 직접 입력" type="number" min="0" max={maxTime} step="any" value={time} onChange={e => { const next = e.currentTarget.valueAsNumber; if (Number.isFinite(next) && next >= 0 && next <= maxTime) onTime(next); }} /> s</span><input id="time-slider" aria-label="살펴볼 시점" type="range" min="0" max={maxTime} step="0.1" value={time} onChange={e => onTime(e.currentTarget.valueAsNumber)} /></div>
    <div className="point-readouts">{result.results.map((r, i) => {
      const point = nearest(r.series, time);
      const segment = r.segments.filter(s => s.start_s <= point.time_s).at(-1);
      return <div key={r.scenario_id} className={`readout condition-${i}`}><span>{conditionName(i)} · 표본 {point.time_s.toFixed(2)} s</span><strong>{point.vo2_l_min.toFixed(4)} <small>L/min</small></strong><span>목표 {point.target_l_min.toFixed(4)} · 가상 부하 {point.load.toFixed(2)}</span>{segment && <span>구간 경과 {(point.time_s - segment.start_s).toFixed(2)} s · 시작 대비 {(point.vo2_l_min - segment.initial_l_min).toFixed(4)} L/min</span>}</div>;
    })}</div>
  </>;
}
