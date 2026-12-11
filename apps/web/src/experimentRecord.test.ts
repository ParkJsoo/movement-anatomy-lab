import { describe, expect, it } from 'vitest';
import { experimentRecord } from './experimentRecord';
import { resultFixture } from './test-fixtures';
import { baseline, makeInput } from './types';

function comparison() {
  const result = resultFixture({ ...makeInput([
    structuredClone(baseline), { ...structuredClone(baseline), id: 'comparison', tau_on_s: 60 },
  ]), request_id: 'record-test' });
  result.results[1].series[2].vo2_l_min = 0.7721632083448399;
  result.results[1].segments[1].tau_s = 60;
  return result;
}

describe('readable experiment record', () => {
  it('pairs executed conditions with actual values and interpretation, without protocol fields', () => {
    const record = experimentRecord(comparison(), 90, false);
    expect(record).toContain('조건 B\n기준 산소섭취량');
    expect(record).toContain('상승 시간상수: 60초');
    expect(record).toContain('산소섭취량: 0.7722 L/min');
    expect(record).toContain('같은 90초에서 B − A: -0.2864 L/min');
    expect(record).toContain('조건 B는 같은 목표에 더 천천히');
    expect(record).not.toMatch(/test-result|canonical_input|schema_version|vo2-lag-v1/);
  });
  it('distinguishes a selected time between samples from the recorded API sample', () => {
    const record = experimentRecord(comparison(), 59.9, false);
    expect(record).toContain('선택한 시점: 59.9초');
    expect(record).toContain('표시한 계산 시점: 60초');
    expect(record).toContain('같은 60초에서 B − A: 0.0000 L/min');
    expect(record).not.toContain('같은 59.9초에서');
  });
  it('does not invent a difference across unmatched samples or outside observation', () => {
    const result = comparison();
    result.results[1].series[2].time_s = 91;
    const unmatched = experimentRecord(result, 90, false);
    expect(unmatched).toContain('표본 시각이 다릅니다(A 90초 / B 91초)');
    expect(unmatched).not.toContain('B − A:');
    const outside = experimentRecord(result, 400, false);
    expect(outside).toContain('관찰 범위 밖');
    expect(outside).not.toContain('B − A:');
  });
});
