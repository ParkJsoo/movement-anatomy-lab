import { describe, expect, it } from 'vitest';
import { PRESETS } from './presets';

describe('teaching example contracts', () => {
  it('isolates on time constant as the only comparison difference', () => {
    for (const preset of PRESETS.filter(p => p.scenarios.length === 2)) {
      const [a, b] = preset.scenarios;
      expect(a.tau_on_s).toBe(30);
      expect(b.tau_on_s).toBe(60);
      expect({ ...b, id: a.id, tau_on_s: a.tau_on_s }).toEqual(a);
    }
  });
  it('keeps the observation window fixed and states the changed exercise interval', () => {
    expect(PRESETS[2].scenarios.every(s => s.duration_s === 360)).toBe(true);
    expect(PRESETS[2].scenarios[0].events).toEqual([
      { at_s: 0, load: 0 }, { at_s: 60, load: 1 }, { at_s: 90, load: 0 },
    ]);
  });
});
