import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLab } from './useLab';
import { resultFixture } from './test-fixtures';
import { PRESETS } from './presets';
import type { AssistantPlan, AssistantRequest, SimulationRequest } from './types';

const response = (value: unknown) => ({ ok: true, status: 200, json: async () => value }) as Response;
function planFor(request: AssistantRequest): AssistantPlan {
  const proposed = structuredClone(request.current);
  proposed.scenarios[0].tau_on_s = 60;
  return { request_id: request.request_id, revision: request.revision, provider: 'offline-rules-v1', action: 'run',
    message: '상승 시간상수를 변경합니다.', changes: [{ scenario_id: proposed.scenarios[0].id, field: 'tau_on_s', label: '조건 A 상승 시간상수', before: '30초', after: '60초' }], proposed_input: proposed };
}
function setup() {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async (url, init) => {
    const request = JSON.parse(init!.body as string);
    return response(String(url).endsWith('/plan') ? planFor(request) : resultFixture(request));
  });
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('offline assistant lifecycle', () => {
  it('previews without mutation, applies once through the shared simulation and links the actual result', async () => {
    const fetcher = setup();
    const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    const before = structuredClone(result.current.scenarios);
    await act(async () => result.current.requestPlan('상승 시간상수를 1분으로 바꿔줘'));
    expect(result.current.assistant.status).toBe('ready');
    expect(result.current.scenarios).toEqual(before);
    expect(fetcher.mock.calls.filter(([url]) => url === '/v1/simulations')).toHaveLength(1);
    act(() => { expect(result.current.applyAssistant()).toBe(true); expect(result.current.applyAssistant()).toBe(false); });
    await waitFor(() => expect(result.current.assistant.status).toBe('done'));
    const request = JSON.parse(fetcher.mock.calls[2][1]!.body as string) as SimulationRequest;
    expect(request.scenarios).toEqual([{ ...before[0], tau_on_s: 60 }]);
    expect(result.current.result?.canonical_input.scenarios).toEqual(request.scenarios);
    expect(result.current.assistant.resultId).toBe(result.current.result?.result_id);
    expect(result.current.stale).toBe(false);
  });

  it('invalidates a pending plan after edits even when values return to the original draft', async () => {
    const fetcher = setup(); const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    const original = structuredClone(result.current.scenarios);
    let resolve!: (value: Response) => void;
    let request!: AssistantRequest; let signal!: AbortSignal;
    fetcher.mockImplementationOnce((_, init) => new Promise<Response>(done => { resolve = done; request = JSON.parse(init!.body as string); signal = init!.signal as AbortSignal; }));
    act(() => { void result.current.requestPlan('상승 시간상수를 60초로 바꿔줘'); });
    act(() => result.current.edit([{ ...original[0], tau_on_s: 80 }]));
    act(() => result.current.edit(original));
    expect(signal.aborted).toBe(true);
    await act(async () => resolve(response(planFor(request))));
    expect(result.current.assistant.status).toBe('idle');
    expect(result.current.assistant.plan).toBeNull();
    expect(result.current.applyAssistant()).toBe(false);
  });

  it('discards previews on preset replacement and on manual calculation', async () => {
    setup(); const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    await act(async () => result.current.requestPlan('상승 시간상수를 60초로 바꿔줘'));
    act(() => result.current.applyPreset(PRESETS[2].scenarios));
    expect(result.current.assistant.plan).toBeNull();
    await waitFor(() => expect(result.current.status).toBe('success'));
    await act(async () => result.current.requestPlan('조건 A의 상승 시간상수를 60초로 바꿔줘'));
    await act(async () => result.current.run());
    expect(result.current.assistant.status).toBe('idle');
  });

  it.each(['clarify', 'unsupported'] as const)('does not execute a %s reply or alter the draft', async action => {
    const fetcher = setup(); const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    const before = structuredClone(result.current.scenarios);
    fetcher.mockImplementationOnce(async (_, init) => response({ ...planFor(JSON.parse(init!.body as string)), action, proposed_input: null, changes: [] }));
    await act(async () => result.current.requestPlan('강도를 두 배로'));
    expect(result.current.assistant.status).toBe(action);
    expect(result.current.applyAssistant()).toBe(false);
    expect(result.current.scenarios).toEqual(before);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('keeps the last successful result and applies draft on calculation failure; retry reuses calculation identity', async () => {
    const fetcher = setup(); const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    const saved = result.current.result;
    await act(async () => result.current.requestPlan('상승 시간상수를 60초로 바꿔줘'));
    fetcher.mockRejectedValueOnce(new TypeError('offline'));
    act(() => { result.current.applyAssistant(); });
    await waitFor(() => expect(result.current.assistant.status).toBe('execution-error'));
    expect(result.current.result).toEqual(saved);
    expect(result.current.scenarios[0].tau_on_s).toBe(60);
    expect(result.current.stale).toBe(true);
    expect(result.current.assistant.resultId).toBeNull();
    const failed = fetcher.mock.calls[2][1]!.body;
    await act(async () => result.current.run());
    expect(fetcher.mock.calls[3][1]!.body).toEqual(failed);
    expect(result.current.status).toBe('success');
  });

  it('cancels a plan, ignores late delivery, and retries identical planning requests without a new identity', async () => {
    const fetcher = setup(); const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    let resolve!: (value: Response) => void; let request!: AssistantRequest;
    fetcher.mockImplementationOnce((_, init) => new Promise<Response>(done => { resolve = done; request = JSON.parse(init!.body as string); }));
    act(() => { void result.current.requestPlan('상승 시간상수를 60초로 바꿔줘'); });
    act(() => result.current.clearAssistant());
    await act(async () => resolve(response(planFor(request))));
    expect(result.current.assistant.plan).toBeNull();
    await act(async () => result.current.requestPlan('상승 시간상수를 60초로 바꿔줘'));
    expect(JSON.parse(fetcher.mock.calls[2][1]!.body as string)).toEqual(request);
    expect(result.current.assistant.status).toBe('ready');
  });

  it('times out planning, rejects a late response, and leaves the independent calculation usable', async () => {
    const fetcher = setup(); const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    let resolve!: (value: Response) => void; let request!: AssistantRequest;
    fetcher.mockImplementationOnce((_, init) => new Promise<Response>(done => { resolve = done; request = JSON.parse(init!.body as string); }));
    vi.useFakeTimers();
    act(() => { void result.current.requestPlan('상승 시간상수를 60초로 바꿔줘'); });
    act(() => vi.advanceTimersByTime(15000));
    expect(result.current.assistant.error).toContain('초과');
    await act(async () => resolve(response(planFor(request))));
    expect(result.current.assistant.status).toBe('error');
    expect(result.current.status).toBe('success');
    await act(async () => result.current.run());
    expect(result.current.status).toBe('success');
  });

  it.each(['request_id', 'revision', 'provider'] as const)('rejects a planning reply with mismatched %s', async key => {
    const fetcher = setup(); const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    fetcher.mockImplementationOnce(async (_, init) => response({ ...planFor(JSON.parse(init!.body as string)), [key]: key === 'revision' ? 999 : 'wrong' }));
    await act(async () => result.current.requestPlan('상승 시간상수를 60초로 바꿔줘'));
    expect(result.current.assistant.status).toBe('error');
    expect(result.current.assistant.error).toContain('일치하지 않습니다');
    expect(result.current.applyAssistant()).toBe(false);
  });
});
