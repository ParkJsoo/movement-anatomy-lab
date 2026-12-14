import type { AssistantPlan, AssistantRequest, SimulationRequest, SimulationResult } from './types';

// JSON parser errors may include part of the reply. Keep it out of the UI.
async function readReply(response: Response) {
  try {
    const result = await response.json();
    if (result && typeof result === 'object') return result;
  } catch { /* Fall through to the same generic message. */ }
  throw Error('API 응답 형식을 확인할 수 없습니다. 다시 시도해 주세요.');
}

export async function planExperiment(request: AssistantRequest, signal: AbortSignal): Promise<AssistantPlan> {
  const response = await fetch('/v1/assistant/plan', {
    method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request), signal,
  });
  if (!response.ok) throw new Error(response.status === 422
    ? '요청과 현재 조건을 확인해 주세요. 비어 있는 값이나 지원 범위 밖의 입력이 있습니다.'
    : `실험 조수 오류 (${response.status}). 조건은 변경하지 않았습니다.`);
  const plan = await readReply(response) as AssistantPlan;
  if (plan.request_id !== request.request_id || plan.revision !== request.revision || plan.provider !== 'offline-rules-v1'
    || !['run', 'clarify', 'unsupported'].includes(plan.action) || typeof plan.message !== 'string'
    || !Array.isArray(plan.changes) || plan.changes.some(change => !change || ['scenario_id', 'field', 'label', 'before', 'after'].some(key => typeof change[key as keyof typeof change] !== 'string'))
    || (plan.action === 'run' ? !plan.proposed_input || plan.proposed_input.schema_version !== request.current.schema_version
      || plan.proposed_input.model_id !== request.current.model_id || JSON.stringify(plan.proposed_input.units) !== JSON.stringify(request.current.units)
      || !Array.isArray(plan.proposed_input.scenarios) || plan.proposed_input.scenarios.length < 1 || plan.proposed_input.scenarios.length > 2
      : plan.proposed_input !== null || plan.changes.length > 0)) {
    throw new Error('변경안의 요청·버전이 일치하지 않습니다. 조건은 변경하지 않았습니다.');
  }
  return plan;
}

export async function simulate(request: SimulationRequest, signal: AbortSignal): Promise<SimulationResult> {
  const response = await fetch('/v1/simulations', {
    method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request), signal,
  });
  if (!response.ok) {
    if (response.status === 422) {
      const body = await readReply(response);
      const details = Array.isArray(body.detail) ? body.detail.map((item: { loc?: (string | number)[]; msg?: string }) => `${item.loc?.join('.') ?? '입력'}: ${item.msg ?? '값을 확인해 주세요.'}`).join(' / ') : '입력값을 확인해 주세요.';
      throw new Error(`입력 검증 실패 — ${details}`);
    }
    throw new Error(`계산 API 오류 (${response.status}). 설정을 보존했습니다. 다시 실행해 주세요.`);
  }
  const result = await readReply(response) as SimulationResult;
  if (result.request_id !== request.request_id || result.model_id !== request.model_id || result.schema_version !== request.schema_version || !Array.isArray(result.results) || result.results.length !== request.scenarios.length) {
    throw new Error('계산 응답의 요청·버전이 일치하지 않습니다. 다시 실행해 주세요.');
  }
  return result;
}
