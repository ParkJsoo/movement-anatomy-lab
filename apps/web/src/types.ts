export interface Scenario {
  id: string;
  baseline_l_min: number;
  amplitude_l_min: number;
  tau_on_s: number;
  tau_off_s: number;
  duration_s: number;
  sample_interval_s: number;
  events: { at_s: number; load: number }[];
}
export interface SimulationInput {
  schema_version: '1.0';
  model_id: 'vo2-lag-v1';
  units: { time: 's'; vo2: 'L/min'; load: 'dimensionless' };
  scenarios: Scenario[];
}
export interface SimulationRequest extends SimulationInput { request_id: string }
export interface AssistantRequest {
  request_id: string;
  revision: number;
  prompt: string;
  current: SimulationInput;
}
export interface AssistantPlan {
  request_id: string;
  revision: number;
  provider: 'offline-rules-v1';
  action: 'run' | 'clarify' | 'unsupported';
  message: string;
  changes: { scenario_id: string; field: string; label: string; before: string; after: string }[];
  proposed_input: SimulationInput | null;
}
export interface Point { time_s: number; load: number; target_l_min: number; vo2_l_min: number }
export interface Segment {
  start_s: number; end_s: number; initial_l_min: number; target_l_min: number; final_l_min: number;
  tau_s: number | null; t63_s: number | null; t90_s: number | null;
  reached63: boolean | null; reached90: boolean | null; reason: 'NO_TRANSITION' | null;
}
export interface SimulationResult {
  schema_version: '1.0'; model_id: 'vo2-lag-v1'; model_version: string;
  request_id: string; result_id: string; input_hash: string; canonical_input: SimulationInput;
  normalizations: { scenario_id: string; code: 'REDUNDANT_EVENT_REMOVED'; at_s: number }[];
  results: { scenario_id: string; series: Point[]; segments: Segment[] }[];
  model_assumptions: string[];
  sources: { id: string; title: string; url: string; accessed: string; rights: string }[];
}
export const baseline: Scenario = {
  id: 'baseline', baseline_l_min: 0.3, amplitude_l_min: 1.2, tau_on_s: 30,
  tau_off_s: 45, duration_s: 360, sample_interval_s: 1,
  events: [{ at_s: 0, load: 0 }, { at_s: 60, load: 1 }, { at_s: 240, load: 0 }],
};
export const makeInput = (scenarios: Scenario[]): SimulationInput => ({
  schema_version: '1.0', model_id: 'vo2-lag-v1',
  units: { time: 's', vo2: 'L/min', load: 'dimensionless' }, scenarios,
});
