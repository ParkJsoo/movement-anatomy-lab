import { compareResults, describeSelection, selectResult } from './insights';
import type { SimulationResult } from './types';

// A readable record of the successful experiment, using the same values and
// interpretation as the screen. Draft inputs and new physiological formulas
// do not belong in this export.
export function experimentRecord(result: SimulationResult, time: number, stale: boolean): string {
  const lines = ['산소섭취 반응 — 실험 기록', '',
    stale ? '마지막으로 계산을 완료한 실험입니다. 현재 편집 중인 조건은 포함하지 않았습니다.' : '현재 화면에서 계산을 완료한 실험입니다.',
    `선택한 시점: ${time}초`, '산소섭취량 단위: L/min', ''];
  for (let index = 0; index < result.canonical_input.scenarios.length; index++) {
    const selected = selectResult(result, time, index);
    const { scenario, point } = selected;
    lines.push(`조건 ${index === 0 ? 'A' : 'B'}`,
      `기준 산소섭취량: ${scenario.baseline_l_min} L/min`,
      `목표 증가량: ${scenario.amplitude_l_min} L/min`,
      `상승 시간상수: ${scenario.tau_on_s}초 / 하강 시간상수: ${scenario.tau_off_s}초`,
      `전체 관찰시간: ${scenario.duration_s}초 / 계산 간격: ${scenario.sample_interval_s}초`,
      `부하 일정: ${scenario.events.map(event => `${event.at_s}초부터 가상 부하 ${event.load}`).join(', ')}`,
      `표시한 계산 시점: ${point.time_s}초${selected.outside ? ' (관찰 범위 밖 — 마지막 값)' : ' (선택 시점에 가장 가까운 값)'}`,
      `산소섭취량: ${point.vo2_l_min.toFixed(4)} L/min / 목표값: ${point.target_l_min.toFixed(4)} L/min`,
      `해석: ${describeSelection(selected)}`, '');
  }
  if (result.canonical_input.scenarios.length === 2) {
    const comparison = compareResults(result, time);
    lines.push('두 조건 비교');
    for (const difference of comparison.differences) lines.push(`${difference.label}: A ${difference.a} / B ${difference.b}`);
    if (comparison.delta !== null) {
      const delta = Math.abs(comparison.delta) < 0.00005 ? 0 : comparison.delta;
      lines.push(`같은 ${comparison.sampleTime}초에서 B − A: ${delta.toFixed(4)} L/min`);
    }
    lines.push(comparison.message, '');
  }
  lines.push('이 실험을 읽을 때',
    '교육용 가상 모형의 결과입니다. 개인의 체력·VO₂max·실제 회복 완료를 추정하지 않습니다.',
    '실측 생리 반응이나 학습 효과는 검증하지 않았습니다.', '', '참고 자료');
  for (const source of result.sources) lines.push(`${source.title}\n${source.url}`);
  return lines.join('\n') + '\n';
}
