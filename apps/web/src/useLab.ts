import { useEffect, useRef, useState } from 'react';
import { planExperiment, simulate } from './api';
import { requestId } from './requestId';
import { baseline, makeInput, type AssistantPlan, type AssistantRequest, type Scenario, type SimulationRequest, type SimulationResult } from './types';

interface AssistantState {
  status: 'idle' | 'planning' | 'ready' | 'clarify' | 'unsupported' | 'error' | 'executing' | 'execution-error' | 'done';
  plan: AssistantPlan | null;
  error: string;
  resultId: string | null;
}
const emptyAssistant: AssistantState = { status: 'idle', plan: null, error: '', resultId: null };
const finiteScenarios = (values: Scenario[]) => values.every(s =>
  [s.baseline_l_min, s.amplitude_l_min, s.tau_on_s, s.tau_off_s, s.duration_s, s.sample_interval_s,
    ...s.events.flatMap(e => [e.at_s, e.load])].every(Number.isFinite));

export function useLab() {
  const [scenarios, setScenarios] = useState<Scenario[]>([structuredClone(baseline)]);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [savedFingerprint, setSavedFingerprint] = useState('');
  const [status, setStatus] = useState<'idle' | 'running' | 'success' | 'error' | 'cancelled'>('idle');
  const [error, setError] = useState('');
  const active = useRef<{ token: number; controller: AbortController; timer: ReturnType<typeof setTimeout> } | null>(null);
  const sequence = useRef(0);
  const revision = useRef(0);
  const [assistant, setAssistant] = useState<AssistantState>(emptyAssistant);
  const assistantSequence = useRef(0);
  const planning = useRef<{ controller: AbortController; timer: ReturnType<typeof setTimeout> } | null>(null);
  const lastPlanRequest = useRef<{ fingerprint: string; request: AssistantRequest } | null>(null);
  const lastRequest = useRef<{ fingerprint: string; request: SimulationRequest } | null>(null);
  const fingerprint = JSON.stringify(makeInput(scenarios));

  const invalidate = () => {
    sequence.current += 1;
    if (active.current) { clearTimeout(active.current.timer); active.current.controller.abort(); active.current = null; }
  };
  const invalidatePlanning = () => {
    assistantSequence.current += 1;
    if (planning.current) { clearTimeout(planning.current.timer); planning.current.controller.abort(); planning.current = null; }
  };
  const clearAssistant = () => { invalidatePlanning(); setAssistant(emptyAssistant); };
  const edit = (next: Scenario[]) => {
    invalidate(); revision.current += 1; clearAssistant(); setScenarios(next); setStatus('idle'); setError('');
  };
  const cancel = () => { invalidate(); clearAssistant(); setStatus('cancelled'); setError('계산을 취소했습니다. 설정과 이전 결과는 보존됩니다.'); };
  const run = async (values: Scenario[], origin?: { plan: AssistantPlan; token: number }) => {
    invalidate();
    if (!origin) clearAssistant();
    const assistantStatus = (nextStatus: AssistantState['status'], resultId: string | null = null) => {
      if (origin && origin.token === assistantSequence.current) setAssistant({ status: nextStatus, plan: origin.plan, error: '', resultId });
    };
    if (!finiteScenarios(values)) {
      assistantStatus('execution-error');
      setStatus('error'); setError('비어 있거나 유한수가 아닌 입력이 있습니다. 모든 숫자 칸을 확인해 주세요.'); return;
    }
    const input = makeInput(structuredClone(values));
    const sentFingerprint = JSON.stringify(input);
    const request = lastRequest.current?.fingerprint === sentFingerprint ? lastRequest.current.request : { ...input, request_id: requestId() };
    lastRequest.current = { fingerprint: sentFingerprint, request };
    const token = sequence.current;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (active.current?.token === token) {
        invalidate(); assistantStatus('execution-error'); setStatus('error'); setError('계산 응답 시간이 초과되었습니다. 로컬 API를 확인하고 다시 실행해 주세요.');
      }
    }, 15000);
    active.current = { token, controller, timer };
    setStatus('running'); setError('');
    try {
      const next = await simulate(request, controller.signal);
      if (sequence.current !== token) return;
      setResult(next); setSavedFingerprint(sentFingerprint); setStatus('success');
      assistantStatus('done', next.result_id);
    } catch (cause) {
      if (sequence.current !== token) return;
      assistantStatus('execution-error');
      setStatus('error'); setError(cause instanceof TypeError ? '계산 API에 연결할 수 없습니다. 로컬 API를 확인하고 다시 실행해 주세요.' : cause instanceof Error ? cause.message : '계산에 실패했습니다. 다시 실행해 주세요.');
    } finally {
      clearTimeout(timer);
      if (active.current?.token === token) active.current = null;
    }
  };
  useEffect(() => { void run([structuredClone(baseline)]); return () => { invalidate(); invalidatePlanning(); }; }, []);
  const applyPreset = (values: Scenario[]) => {
    const next = structuredClone(values);
    edit(next);
    void run(next);
  };
  const requestPlan = async (prompt: string) => {
    invalidatePlanning();
    if (!prompt.trim() || prompt.length > 500 || !finiteScenarios(scenarios)) {
      setAssistant({ ...emptyAssistant, status: 'error', error: '요청은 1~500자로 입력하고 현재 조건의 빈 숫자 칸을 채워 주세요.' }); return;
    }
    const input = { prompt: prompt.trim(), revision: revision.current, current: makeInput(structuredClone(scenarios)) };
    const key = JSON.stringify(input);
    const request = lastPlanRequest.current?.fingerprint === key ? lastPlanRequest.current.request : { ...input, request_id: requestId() };
    lastPlanRequest.current = { fingerprint: key, request };
    const token = assistantSequence.current;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (token === assistantSequence.current) {
        invalidatePlanning(); setAssistant({ ...emptyAssistant, status: 'error', error: '변경안 응답 시간이 초과되었습니다. 요청을 다시 확인할 수 있습니다.' });
      }
    }, 15000);
    planning.current = { controller, timer };
    setAssistant({ ...emptyAssistant, status: 'planning' });
    try {
      const plan = await planExperiment(request, controller.signal);
      if (token !== assistantSequence.current || request.revision !== revision.current) return;
      setAssistant({ ...emptyAssistant, plan, status: plan.action === 'run' ? 'ready' : plan.action });
    } catch (cause) {
      if (token !== assistantSequence.current) return;
      setAssistant({ ...emptyAssistant, status: 'error', error: cause instanceof TypeError ? '실험 조수에 연결할 수 없습니다. 조건은 변경하지 않았습니다.' : cause instanceof Error ? cause.message : '변경안을 만들지 못했습니다.' });
    } finally {
      clearTimeout(timer);
      if (token === assistantSequence.current) planning.current = null;
    }
  };
  const applyAssistant = () => {
    const plan = assistant.plan;
    if (assistant.status !== 'ready' || !plan?.proposed_input || plan.revision !== revision.current) return false;
    revision.current += 1;
    const next = structuredClone(plan.proposed_input.scenarios);
    setScenarios(next);
    setAssistant({ status: 'executing', plan, error: '', resultId: null });
    void run(next, { plan, token: assistantSequence.current });
    return true;
  };
  return { scenarios, edit, result, status, error, run: () => run(scenarios), applyPreset, cancel,
    assistant, requestPlan, applyAssistant, clearAssistant,
    stale: result !== null && (fingerprint !== savedFingerprint || status === 'error' || status === 'cancelled' || status === 'running') };
}
