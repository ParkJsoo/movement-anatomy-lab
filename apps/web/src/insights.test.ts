import { describe, expect, it } from 'vitest';
import { compareResults, describeSelection, selectResult } from './insights';
import { baseline, makeInput } from './types';
import { resultFixture } from './test-fixtures';

// Contract-level presentation tests. The real API values and layout are also
// checked in Playwright; physiological calculations remain in Python tests.
function comparison() {
  const result = resultFixture({ ...makeInput([
    structuredClone(baseline), { ...structuredClone(baseline), id: 'comparison', tau_on_s: 60 },
  ]), request_id: 'insight-test' });
  result.results[1].series[2].vo2_l_min = 0.7721632083448399;
  result.results[1].segments[1].tau_s = 60;
  result.results[1].segments[1].t63_s = 60;
  result.results[1].segments[2].initial_l_min = 1.4402555179585632;
  return result;
}

describe('executed result insights', () => {
  it('connects the executed tau difference with exact API samples, ignoring identifiers', () => {
    const result = comparison();
    const insight = compareResults(result, 90);
    expect(insight.differences).toEqual([{ key: 'tau_on_s', label: '상승 τ', a: '30 초', b: '60 초', kind: 'model' }]);
    expect(insight.sharedLabels).toContain('부하 일정');
    expect(insight.delta).toBeCloseTo(-0.2863814622494293, 12);
    expect(insight.sampleTime).toBe(90);
    expect(insight.message).toContain('조건 B');
    expect(insight.message).toContain('더 천천히');
    // Selection is linked by scenario ID, even if output order changes.
    result.results.reverse();
    expect(compareResults(result, 90)).toEqual(insight);
  });

  it('does not invent a comparison when nearest API samples have different times', () => {
    const result = comparison();
    result.results[1].series[2].time_s = 91;
    const insight = compareResults(result, 90);
    expect(insight.comparable).toBe(false);
    expect(insight.delta).toBeNull();
    expect(insight.message).toContain('A 90초 / B 91초');
    expect(insight.message).toContain('표본 시각이 다릅니다');
  });

  it('rejects a time beyond either observation even if the nearest endpoints coincide', () => {
    const result = comparison();
    result.canonical_input.scenarios[1].duration_s = 900;
    const insight = compareResults(result, 360.1);
    expect(selectResult(result, 360.1).point.time_s).toBe(360);
    expect(insight.delta).toBeNull();
    expect(insight.message).toContain('조건 A 관찰 범위 밖');
    expect(compareResults(result, 360).comparable).toBe(true);
  });

  it('keeps different recovery starting values separate from identical decay time constants', () => {
    const insight = compareResults(comparison(), 240);
    expect(insight.message).toContain('두 조건 모두 45초');
    expect(insight.message).toContain('시작값이 다릅니다');
    expect(insight.message).toContain('더 빠른 회복이라고 해석하지 않습니다');
  });

  it('does not assign a multi-variable difference to tau alone', () => {
    const result = comparison();
    result.canonical_input.scenarios[1].amplitude_l_min = 2;
    expect(compareResults(result, 90).message).toContain('한 변수만의 영향으로 해석하지 않습니다');
    result.canonical_input.scenarios[1].events[1].at_s = 70;
    expect(compareResults(result, 90).differences.find(item => item.key === 'events')?.b).toContain('70초: 부하 1');
  });

  it('distinguishes observation changes from changed model parameters', () => {
    const result = comparison();
    result.canonical_input.scenarios[1].duration_s = 900;
    const insight = compareResults(result, 90);
    expect(insight.differences.map(item => item.kind)).toEqual(['model', 'observation']);
    expect(insight.sharedLabels).not.toContain('관찰시간');
    expect(insight.message).toContain('모형 변수 중 상승 시간상수만');
    result.canonical_input.scenarios[1].tau_on_s = 30;
    expect(compareResults(result, 90).message).toContain('관찰·표본 설정만');
  });

  it('handles unchanged phases and identical conditions without a response-time claim', () => {
    const result = comparison();
    expect(compareResults(result, 0).message).toContain('변화가 없습니다');
    expect(describeSelection(selectResult(result, 0))).toContain('해당하지 않습니다');
    result.canonical_input.scenarios[1] = { ...structuredClone(baseline), id: 'different-id' };
    result.results[1] = { ...structuredClone(result.results[0]), scenario_id: 'different-id' };
    expect(compareResults(result, 90).delta).toBe(0);
    expect(compareResults(result, 90).differences).toHaveLength(0);
  });

  it('selects the new phase at a boundary and does not infer direction from decreasing load', () => {
    const result = comparison();
    expect(selectResult(result, 59.9).phase.start_s).toBe(60);
    expect(describeSelection(selectResult(result, 59.9))).toContain('올라갑니다');
    const output = result.results[0];
    result.canonical_input.scenarios[0].events[2].load = 0.5;
    output.series[3] = { time_s: 240, load: 0.5, target_l_min: 0.9, vo2_l_min: 0.7 };
    output.segments[2] = { ...output.segments[1], start_s: 240, end_s: 360, initial_l_min: 0.7, target_l_min: 0.9 };
    const selection = selectResult(result, 240);
    expect(selection.phase.label).toBe('부하 감소');
    expect(describeSelection(selection)).toContain('올라갑니다');
  });

  it('does not describe an unobserved response after an event at the final time', () => {
    const result = comparison();
    for (const scenario of result.canonical_input.scenarios) scenario.events.push({ at_s: 360, load: 1 });
    for (const output of result.results) output.series.at(-1)!.target_l_min = 1.5;
    expect(selectResult(result, 360).phase.label).toBe('종료 시점 전환');
    expect(describeSelection(selectResult(result, 360))).toContain('이후 반응은 관찰하지 않았습니다');
    expect(compareResults(result, 360).message).toContain('이후 반응은 관찰하지 않았습니다');
  });

  it('supports a single successful result without fabricating a second condition', () => {
    const result = comparison();
    result.canonical_input.scenarios.pop(); result.results.pop();
    const insight = compareResults(result, 90);
    expect(insight.delta).toBeNull();
    expect(insight.message).toContain('목표 1.500 L/min');
    expect(insight.message).not.toContain('조건 B');
  });

  it.each(['baseline_l_min', 'amplitude_l_min'] as const)('does not claim a tau difference when only %s differs in flat phases', key => {
    const result = comparison();
    result.canonical_input.scenarios[1] = { ...structuredClone(baseline), id: 'comparison', [key]: key === 'baseline_l_min' ? 0.5 : 2 };
    for (const [index, scenario] of result.canonical_input.scenarios.entries()) {
      scenario.events = [{ at_s: 0, load: 0 }];
      const output = result.results[index];
      output.series = [0, 90, 360].map(time_s => ({ time_s, load: 0, target_l_min: scenario.baseline_l_min, vo2_l_min: scenario.baseline_l_min }));
      output.segments = [{ ...output.segments[0], end_s: 360, initial_l_min: scenario.baseline_l_min, target_l_min: scenario.baseline_l_min, final_l_min: scenario.baseline_l_min }];
    }
    const insight = compareResults(result, 90);
    expect(insight.message).toContain('반응 시간 지표는 해당하지 않습니다');
    expect(insight.message).not.toContain('시간상수의 차이');
    expect(insight.differences.map(item => item.key)).toEqual([key]);
  });
});
