import { baseline, type Scenario } from './types';

interface Preset {
  id: 'baseline' | 'slower' | 'short';
  title: string;
  description: string;
  scenarios: Scenario[];
}

const shortExercise: Scenario = {
  ...structuredClone(baseline),
  events: [{ at_s: 0, load: 0 }, { at_s: 60, load: 1 }, { at_s: 90, load: 0 }],
};

// Original teaching examples. These are inputs, not alternate model calculations.
export const PRESETS: Preset[] = [
  {
    id: 'baseline', title: '시작과 회복',
    description: '60초 시작 · 240초 중단',
    scenarios: [structuredClone(baseline)],
  },
  {
    id: 'slower', title: '반응 속도 비교',
    description: '같은 운동 · 상승 τ 30초와 60초',
    scenarios: [structuredClone(baseline), { ...structuredClone(baseline), id: 'comparison', tau_on_s: 60 }],
  },
  {
    id: 'short', title: '짧은 운동 비교',
    description: '60–90초 운동 · 360초까지 관찰',
    scenarios: [structuredClone(shortExercise), { ...structuredClone(shortExercise), id: 'comparison', tau_on_s: 60 }],
  },
];
