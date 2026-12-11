import { useEffect, useRef, useState } from 'react';
import { simulate } from './api';
import { baseline, makeInput, type Scenario, type SimulationRequest, type SimulationResult } from './types';

export function useLab() {
  const [scenarios, setScenarios] = useState<Scenario[]>([structuredClone(baseline)]);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [savedFingerprint, setSavedFingerprint] = useState('');
  const [status, setStatus] = useState<'idle' | 'running' | 'success' | 'error' | 'cancelled'>('idle');
  const [error, setError] = useState('');
  const active = useRef<{ token: number; controller: AbortController; timer: ReturnType<typeof setTimeout> } | null>(null);
  const sequence = useRef(0);
  const lastRequest = useRef<{ fingerprint: string; request: SimulationRequest } | null>(null);
  const fingerprint = JSON.stringify(makeInput(scenarios));

  const invalidate = () => {
    sequence.current += 1;
    if (active.current) { clearTimeout(active.current.timer); active.current.controller.abort(); active.current = null; }
  };
  const edit = (next: Scenario[]) => {
    invalidate(); setScenarios(next); setStatus('idle'); setError('');
  };
  const cancel = () => { invalidate(); setStatus('cancelled'); setError('계산을 취소했습니다. 설정과 이전 결과는 보존됩니다.'); };
  const run = async (values: Scenario[]) => {
    invalidate();
    if (values.some(s => [s.baseline_l_min, s.amplitude_l_min, s.tau_on_s, s.tau_off_s, s.duration_s, s.sample_interval_s, ...s.events.flatMap(e => [e.at_s, e.load])].some(v => !Number.isFinite(v)))) {
      setStatus('error'); setError('비어 있거나 유한수가 아닌 입력이 있습니다. 모든 숫자 칸을 확인해 주세요.'); return;
    }
    const input = makeInput(structuredClone(values));
    const sentFingerprint = JSON.stringify(input);
    const request = lastRequest.current?.fingerprint === sentFingerprint ? lastRequest.current.request : { ...input, request_id: crypto.randomUUID() };
    lastRequest.current = { fingerprint: sentFingerprint, request };
    const token = sequence.current;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (active.current?.token === token) {
        invalidate(); setStatus('error'); setError('계산 응답 시간이 초과되었습니다. 로컬 API를 확인하고 다시 실행해 주세요.');
      }
    }, 15000);
    active.current = { token, controller, timer };
    setStatus('running'); setError('');
    try {
      const next = await simulate(request, controller.signal);
      if (sequence.current !== token) return;
      setResult(next); setSavedFingerprint(sentFingerprint); setStatus('success');
    } catch (cause) {
      if (sequence.current !== token) return;
      setStatus('error'); setError(cause instanceof TypeError ? '계산 API에 연결할 수 없습니다. 로컬 API를 확인하고 다시 실행해 주세요.' : cause instanceof Error ? cause.message : '계산에 실패했습니다. 다시 실행해 주세요.');
    } finally {
      clearTimeout(timer);
      if (active.current?.token === token) active.current = null;
    }
  };
  useEffect(() => { void run([structuredClone(baseline)]); return invalidate; }, []);
  const applyPreset = (values: Scenario[]) => {
    const next = structuredClone(values);
    edit(next);
    void run(next);
  };
  return { scenarios, edit, result, status, error, run: () => run(scenarios), applyPreset, cancel,
    stale: result !== null && (fingerprint !== savedFingerprint || status === 'error' || status === 'cancelled' || status === 'running') };
}
