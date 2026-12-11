import type { SimulationRequest, SimulationResult } from './types';

// Contract fixtures only; numerical accuracy is verified in the Python engine tests.
export function resultFixture(request: SimulationRequest, id = 'test-result'): SimulationResult {
  const { request_id, ...canonical_input } = structuredClone(request);
  return {
    request_id, schema_version: '1.0', model_id: 'vo2-lag-v1', model_version: '1.0.0',
    result_id: id, input_hash: 'test-hash', canonical_input, normalizations: [],
    results: request.scenarios.map(s => ({ scenario_id: s.id, series: [
      { time_s: 0, load: 0, target_l_min: 0.3, vo2_l_min: 0.3 },
      { time_s: 60, load: 1, target_l_min: 1.5, vo2_l_min: 0.3 },
      { time_s: 90, load: 1, target_l_min: 1.5, vo2_l_min: 1.0585446705942692 },
      { time_s: 240, load: 0, target_l_min: 0.3, vo2_l_min: 1.4970254973880004 },
      { time_s: 360, load: 0, target_l_min: 0.3, vo2_l_min: 0.38317346276020886 },
    ], segments: [
      { start_s: 0, end_s: 60, initial_l_min: 0.3, target_l_min: 0.3, final_l_min: 0.3, tau_s: null, t63_s: null, t90_s: null, reached63: null, reached90: null, reason: 'NO_TRANSITION' },
      { start_s: 60, end_s: 240, initial_l_min: 0.3, target_l_min: 1.5, final_l_min: 1.4970254973880004, tau_s: 30, t63_s: 30, t90_s: 69.07755278982138, reached63: true, reached90: true, reason: null },
      { start_s: 240, end_s: 360, initial_l_min: 1.4970254973880004, target_l_min: 0.3, final_l_min: 0.38317346276020886, tau_s: 45, t63_s: 45, t90_s: 103.61632918473206, reached63: true, reached90: true, reason: null },
    ] })),
    model_assumptions: ['교육용 가상 모형입니다.'], sources: [],
  };
}
