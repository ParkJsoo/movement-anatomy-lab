import type { SimulationRequest, SimulationResult } from './types';

export async function simulate(request: SimulationRequest, signal: AbortSignal): Promise<SimulationResult> {
  const response = await fetch('/v1/simulations', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request), signal,
  });
  if (!response.ok) {
    if (response.status === 422) {
      const body = await response.json();
      const details = Array.isArray(body.detail) ? body.detail.map((item: { loc?: (string | number)[]; msg?: string }) => `${item.loc?.join('.') ?? '입력'}: ${item.msg ?? '값을 확인해 주세요.'}`).join(' / ') : '입력값을 확인해 주세요.';
      throw new Error(`입력 검증 실패 — ${details}`);
    }
    throw new Error(`계산 API 오류 (${response.status}). 설정을 보존했습니다. 다시 실행해 주세요.`);
  }
  const result = await response.json() as SimulationResult;
  if (result.request_id !== request.request_id || result.model_id !== request.model_id || result.schema_version !== request.schema_version || !Array.isArray(result.results) || result.results.length !== request.scenarios.length) {
    throw new Error('계산 응답의 요청·버전이 일치하지 않습니다. 다시 실행해 주세요.');
  }
  return result;
}
