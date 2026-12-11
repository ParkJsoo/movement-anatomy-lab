import type { Point, Scenario, Segment, SimulationResult } from './types';

// Presentation selectors only: every value comes from a successful API result.
// This module does not interpolate samples or calculate a physiological response.
export function nearest(series: Point[], time: number): Point {
  return series.reduce((best, point) => Math.abs(point.time_s - time) < Math.abs(best.time_s - time) ? point : best, series[0]);
}
export interface ResultSelection {
  scenario: Scenario;
  point: Point;
  segment: Segment | undefined;
  outside: boolean;
  phase: { start_s: number; end_s: number; load: number; label: string };
}
export function selectResult(result: SimulationResult, time: number, index = 0): ResultSelection {
  const scenario = result.canonical_input.scenarios[index];
  const output = result.results.find(item => item.scenario_id === scenario.id)!;
  const point = nearest(output.series, time);
  const eventIndex = scenario.events.filter(event => event.at_s <= point.time_s).length - 1;
  const event = scenario.events[eventIndex];
  const end = scenario.events[eventIndex + 1]?.at_s ?? scenario.duration_s;
  const label = event.at_s === scenario.duration_s ? '종료 시점 전환'
    : eventIndex === 0 ? event.load === 0 ? '시작 전' : '초기 부하'
      : event.load === 0 ? '부하 중단'
        : event.load > scenario.events[eventIndex - 1].load ? '부하 증가' : '부하 감소';
  return {
    scenario, point, outside: time < 0 || time > scenario.duration_s,
    segment: output.segments.filter(segment => segment.start_s <= point.time_s).at(-1),
    phase: { start_s: event.at_s, end_s: end, load: event.load, label },
  };
}
export function describeSelection(selection: ResultSelection): string {
  const { point, segment, outside, phase } = selection;
  if (outside) return `관찰 범위 밖입니다. ${point.time_s}초의 종료 표본 ${point.vo2_l_min.toFixed(4)} L/min을 표시하며 이후 계산값은 없습니다.`;
  if (phase.start_s === phase.end_s) return `관찰 종료 시점에 목표가 ${point.target_l_min.toFixed(3)} L/min으로 바뀌었습니다. 이후 반응은 관찰하지 않았습니다.`;
  if (!segment || segment.reason === 'NO_TRANSITION') return `시작값과 목표값 ${point.target_l_min.toFixed(3)} L/min이 같습니다. 변화가 없으므로 반응 시간 지표는 해당하지 않습니다.`;
  return `계산값은 ${segment.initial_l_min.toFixed(3)} L/min에서 목표 ${segment.target_l_min.toFixed(3)} L/min을 향해 ${segment.target_l_min > segment.initial_l_min ? '올라갑니다' : '내려갑니다'}. 이 구간의 시간상수는 ${segment.tau_s}초입니다.`;
}
export interface ConditionDifference {
  key: keyof Scenario; label: string; a: string; b: string; kind: 'model' | 'observation';
}
const fields = [
  ['baseline_l_min', '기준값', 'L/min', 'model'],
  ['amplitude_l_min', '목표 증가량', 'L/min', 'model'],
  ['tau_on_s', '상승 τ', '초', 'model'],
  ['tau_off_s', '하강 τ', '초', 'model'],
  ['duration_s', '관찰시간', '초', 'observation'],
  ['sample_interval_s', '표본 간격', '초', 'observation'],
] as const;
export interface ResultComparison {
  differences: ConditionDifference[];
  sharedLabels: string[];
  comparable: boolean;
  delta: number | null;
  sampleTime: number | null;
  message: string;
}
const sameTime = (a: number, b: number) => Math.abs(a - b) <= 1e-9;
const eventText = (scenario: Scenario) => scenario.events.map(event => `${event.at_s}초: 부하 ${event.load}`).join(' / ');

export function compareResults(result: SimulationResult, time: number): ResultComparison {
  const a = selectResult(result, time, 0);
  const base: ResultComparison = { differences: [], sharedLabels: [], comparable: false, delta: null, sampleTime: null, message: describeSelection(a) };
  if (result.canonical_input.scenarios.length < 2) return base;
  const b = selectResult(result, time, 1);
  for (const [key, label, unit, kind] of fields) {
    if (a.scenario[key] === b.scenario[key]) base.sharedLabels.push(label);
    else base.differences.push({ key, label, a: `${a.scenario[key]} ${unit}`, b: `${b.scenario[key]} ${unit}`, kind });
  }
  if (JSON.stringify(a.scenario.events) === JSON.stringify(b.scenario.events)) base.sharedLabels.push('부하 일정');
  else base.differences.push({ key: 'events', label: '부하 일정', a: eventText(a.scenario), b: eventText(b.scenario), kind: 'model' });
  if (a.outside || b.outside) {
    base.message = `${[a.outside ? '조건 A' : '', b.outside ? '조건 B' : ''].filter(Boolean).join('·')} 관찰 범위 밖입니다. 종료 표본과 현재 시점의 값을 빼서 비교하지 않습니다.`;
    return base;
  }
  if (!sameTime(a.point.time_s, b.point.time_s)) {
    base.message = `표본 시각이 다릅니다(A ${a.point.time_s}초 / B ${b.point.time_s}초). 같은 시각의 표본을 선택해야 차이를 비교할 수 있습니다.`;
    return base;
  }
  base.comparable = true;
  base.delta = b.point.vo2_l_min - a.point.vo2_l_min;
  base.sampleTime = a.point.time_s;
  const modelDifferences = base.differences.filter(item => item.kind === 'model');
  if (modelDifferences.length === 0) {
    base.message = base.differences.length === 0 ? '두 조건의 실행된 입력은 같습니다. 같은 시각의 계산값도 같습니다.' : '모형 조건은 같고 관찰·표본 설정만 다릅니다. 같은 시각의 계산값을 비교합니다.';
    return base;
  }
  if (modelDifferences.length > 1) {
    base.message = '여러 모형 조건이 함께 달라졌습니다. 현재 수치 차이를 한 변수만의 영향으로 해석하지 않습니다.';
    return base;
  }
  const sa = a.segment, sb = b.segment;
  const intervalsMatch = sa && sb && sameTime(sa.start_s, sb.start_s) && sameTime(sa.end_s, sb.end_s);
  const terminal = a.phase.start_s === a.phase.end_s || b.phase.start_s === b.phase.end_s;
  if (terminal) {
    base.message = '관찰 종료 시점의 표본입니다. 종료 시점에 바뀐 부하에 대한 이후 반응은 관찰하지 않았습니다.';
  } else if (intervalsMatch && sa.target_l_min === sb.target_l_min && sa.target_l_min < sa.initial_l_min && sb.target_l_min < sb.initial_l_min && sa.tau_s === sb.tau_s && sa.initial_l_min !== sb.initial_l_min) {
    base.message = `하강 시간상수는 두 조건 모두 ${sa.tau_s}초지만 이 구간의 시작값이 다릅니다. 낮은 수치만으로 더 빠른 회복이라고 해석하지 않습니다.`;
  } else if (intervalsMatch && modelDifferences[0].key === 'tau_on_s' && sa.target_l_min > sa.initial_l_min && sb.target_l_min > sb.initial_l_min) {
    const slower = a.scenario.tau_on_s > b.scenario.tau_on_s ? 'A' : 'B';
    base.message = `모형 변수 중 상승 시간상수만 다릅니다. τ가 더 큰 조건 ${slower}는 같은 목표에 더 천천히 접근하도록 설정됐습니다.`;
  } else if (intervalsMatch && modelDifferences[0].key === 'tau_off_s' && sa.target_l_min < sa.initial_l_min && sb.target_l_min < sb.initial_l_min) {
    const slower = a.scenario.tau_off_s > b.scenario.tau_off_s ? 'A' : 'B';
    base.message = `모형 변수 중 하강 시간상수만 다릅니다. τ가 더 큰 조건 ${slower}는 목표를 향해 더 천천히 내려가도록 설정됐습니다.`;
  } else if (sa?.reason === 'NO_TRANSITION' && sb?.reason === 'NO_TRANSITION') {
    base.message = '현재 두 구간에는 시작값과 목표값 사이 변화가 없습니다. 변화가 없으므로 반응 시간 지표는 해당하지 않습니다.';
  } else {
    base.message = `${modelDifferences[0].label}이 다른 실행 결과입니다. 선택한 표본의 차이이며 개인의 체력이나 회복 속도 우열을 뜻하지 않습니다.`;
  }
  return base;
}
