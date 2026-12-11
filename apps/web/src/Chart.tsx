import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { MousePointer2 } from 'lucide-react';
import type { Point, Scenario, SimulationResult } from './types';

export const conditionName = (index: number) => index === 0 ? '조건 A' : '조건 B';
export function nearest(series: Point[], time: number) {
  return series.reduce((best, point) => Math.abs(point.time_s - time) < Math.abs(best.time_s - time) ? point : best, series[0]);
}
function phaseName(scenario: Scenario, index: number) {
  const event = scenario.events[index];
  if (index === 0) return event.load === 0 ? '시작 전' : '초기 부하';
  if (event.load === 0) return '부하 중단';
  return event.load > scenario.events[index - 1].load ? '부하 증가' : '부하 감소';
}
export function Chart({ result, time, onTime }: { result: SimulationResult; time: number; onTime: (time: number) => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const measure = () => { const next = frame.current?.getBoundingClientRect().width; if (next && next > 0) setWidth(next); };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    if (frame.current) observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  const maxTime = useMemo(() => Math.max(...result.canonical_input.scenarios.map(s => s.duration_s)), [result]);
  const peak = useMemo(() => result.results.reduce((max, r) => r.series.reduce((m, p) => Math.max(m, p.target_l_min, p.vo2_l_min), max), 0.5), [result]);
  const allSeries = useMemo(() => result.results.flatMap(r => r.series), [result]);
  const top = Math.ceil(peak * 1.12 * 10) / 10;
  const height = width < 500 ? 280 : 300;
  const left = 52, right = width - 20, bottom = height - 38;
  const x = (v: number) => left + v / maxTime * (right - left);
  const y = (v: number) => bottom - v / top * (bottom - 34);
  const path = (series: Point[], target: boolean) => series.map((p, i) => {
    if (i === 0) return `M ${x(p.time_s)} ${y(target ? p.target_l_min : p.vo2_l_min)}`;
    return target ? `H ${x(p.time_s)} V ${y(p.target_l_min)}` : `L ${x(p.time_s)} ${y(p.vo2_l_min)}`;
  }).join(' ');
  const paths = useMemo(() => result.results.map(r => ({ target: path(r.series, true), response: path(r.series, false) })), [result, width]);
  const selectPointerTime = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const position = (event.clientX - rect.left) / rect.width * width;
    const requested = Math.max(0, Math.min(maxTime, (position - left) / (right - left) * maxTime));
    // Selection snaps to an existing API sample; no response curve is calculated here.
    onTime(nearest(allSeries, requested).time_s);
  };
  const timelineScenarios = result.canonical_input.scenarios.filter((s, i, all) => i === 0 || JSON.stringify(s.events) !== JSON.stringify(all[0].events) || s.duration_s !== all[0].duration_s);
  const ticks = width < 500 ? 4 : 6;
  return <div className="chart-content">
    <div className="chart-toolbar"><div className="legend" aria-label="그래프 범례">{result.results.map((r, i) => <span key={r.scenario_id} className={`legend-condition condition-${i}`}><span className="line-key response" /><b>{conditionName(i)}</b> 계산값</span>)}<span className="legend-target"><span className="line-key target" /> 목표값</span></div><span className="pointer-hint"><MousePointer2 size={13} aria-hidden="true" /> 그래프를 눌러 시점 선택</span></div>
    <div className="chart-frame" ref={frame}>
      <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby="chart-title" aria-describedby="chart-desc"
        onPointerDown={event => { dragging.current = true; event.currentTarget.setPointerCapture?.(event.pointerId); selectPointerTime(event); }}
        onPointerMove={event => { if (dragging.current) selectPointerTime(event); }}
        onPointerUp={event => { dragging.current = false; event.currentTarget.releasePointerCapture?.(event.pointerId); }}
        onPointerCancel={() => { dragging.current = false; }}>
        <title id="chart-title">시간에 따른 산소섭취 목표값과 계산값</title>
        <desc id="chart-desc">가로축 시간(초), 세로축 산소섭취량(L/min). 조건 A 계산값은 실선, 조건 B는 긴 파선, 목표값은 점선입니다. 그래프를 누르거나 아래 시점 입력과 슬라이더로 같은 표본을 선택할 수 있습니다. 모든 값은 전체 수치 표에도 있습니다.</desc>
        {[0, 1, 2, 3, 4].map(i => <g key={i}><line className="grid-line" x1={left} x2={right} y1={y(top * i / 4)} y2={y(top * i / 4)} /><text x={left - 10} y={y(top * i / 4) + 4} textAnchor="end">{(top * i / 4).toFixed(2)}</text></g>)}
        {Array.from({ length: ticks + 1 }, (_, i) => <text key={i} x={x(maxTime * i / ticks)} y={bottom + 24} textAnchor="middle">{(maxTime * i / ticks).toFixed(0)}</text>)}
        <text x={left} y="17" className="axis-title">산소섭취량 · L/min</text>
        <text x={right} y="17" textAnchor="end" className="axis-title">시간 · s</text>
        {result.canonical_input.scenarios[0].events.slice(1).map(event => <line key={event.at_s} className="event-line" x1={x(event.at_s)} x2={x(event.at_s)} y1="30" y2={bottom} />)}
        {result.results.map((r, i) => <g key={r.scenario_id} className={`condition-${i}`}><path d={paths[i].target} className="curve target" /><path d={paths[i].response} className="curve response" /></g>)}
        <line x1={x(time)} x2={x(time)} y1="28" y2={bottom} className="cursor-line" />
        {result.results.map((r, i) => { const point = nearest(r.series, time); return <circle key={r.scenario_id} cx={x(point.time_s)} cy={y(point.vo2_l_min)} r="5" className={`point condition-${i}`} />; })}
      </svg>
    </div>
    <div className="timeline-rows" aria-label="실행된 부하 구간">{timelineScenarios.map(scenario => {
      const index = result.canonical_input.scenarios.findIndex(s => s.id === scenario.id);
      return <div className="timeline-row" key={scenario.id}><span className="timeline-label">{timelineScenarios.length === 1 ? '부하' : conditionName(index)}</span><div className="phase-strip">{scenario.events.map((event, i) => {
        const end = scenario.events[i + 1]?.at_s ?? scenario.duration_s;
        if (end === event.at_s) return null;
        return <span className={event.load > 0 ? 'loaded' : ''} key={event.at_s} style={{ flexBasis: `${(end - event.at_s) / maxTime * 100}%` }} title={`${phaseName(scenario, i)}: ${event.at_s}–${end} s, 가상 부하 ${event.load}`}><span className="phase-caption"><b>{phaseName(scenario, i)}</b><small>{event.at_s}–{end} s</small></span></span>;
      })}</div></div>;
    })}</div>
    <div className="time-control"><label htmlFor="time-slider">선택 시점</label><input id="time-slider" aria-label="살펴볼 시점" type="range" min="0" max={maxTime} step="0.1" value={time} onChange={e => onTime(e.currentTarget.valueAsNumber)} /><span className="time-number"><input aria-label="시점 직접 입력" type="number" min="0" max={maxTime} step="any" value={time} onChange={e => { const next = e.currentTarget.valueAsNumber; if (Number.isFinite(next) && next >= 0 && next <= maxTime) onTime(next); }} /><span>s</span></span></div>
    <div className="point-readouts">{result.results.map((r, i) => {
      const point = nearest(r.series, time);
      const segment = r.segments.filter(s => s.start_s <= point.time_s).at(-1);
      return <div key={r.scenario_id} className={`readout condition-${i}`}><div className="readout-label"><span className="condition-dot" /><b>{conditionName(i)}</b><span>표본 {point.time_s.toFixed(2)} s</span></div><div className="readout-values"><div><span>계산값</span><strong>{point.vo2_l_min.toFixed(4)} <small>L/min</small></strong></div><div><span>목표값</span><b>{point.target_l_min.toFixed(4)} <small>L/min</small></b></div></div>{segment && <p>부하 {point.load.toFixed(2)}<span>구간 경과 {(point.time_s - segment.start_s).toFixed(2)} s</span><span>변화 {(point.vo2_l_min - segment.initial_l_min).toFixed(4)} L/min</span></p>}</div>;
    })}</div>
  </div>;
}
