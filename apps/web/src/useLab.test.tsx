import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLab } from './useLab';
import type { SimulationRequest } from './types';
import { resultFixture } from './test-fixtures';
import { PRESETS } from './presets';

const response = (body: unknown, status = 200) => ({ ok: status === 200, status, json: async () => body }) as Response;
const requestOf = (init?: RequestInit) => JSON.parse(init!.body as string) as SimulationRequest;
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('shared simulation lifecycle', () => {
  it('loads and executes a fresh preset while invalidating a pending edited request', async () => {
    const pending: { resolve: (value: Response) => void; request: SimulationRequest; signal: AbortSignal }[] = [];
    vi.stubGlobal('fetch', vi.fn((_: unknown, init: RequestInit) => new Promise<Response>(resolve => pending.push({ resolve, request: requestOf(init), signal: init.signal as AbortSignal }))));
    const { result } = renderHook(useLab);
    act(() => result.current.applyPreset(PRESETS[1].scenarios));
    expect(pending[0].signal.aborted).toBe(true);
    expect(pending[1].request.scenarios.map(s => s.tau_on_s)).toEqual([30, 60]);
    await act(async () => pending[1].resolve(response(resultFixture(pending[1].request, 'comparison'))));
    await act(async () => pending[0].resolve(response(resultFixture(pending[0].request, 'stale'))));
    expect(result.current.result?.result_id).toBe('comparison');
    expect(result.current.stale).toBe(false);
    act(() => result.current.edit([{ ...result.current.scenarios[0], tau_on_s: 80 }]));
    expect(PRESETS[1].scenarios[0].tau_on_s).toBe(30);
    act(() => result.current.applyPreset(PRESETS[0].scenarios));
    expect(result.current.scenarios).toHaveLength(1);
  });
  it('keeps a successful result when a new example fails and retries the selected example', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (_, init) => response(resultFixture(requestOf(init), 'saved')));
    vi.stubGlobal('fetch', fetcher);
    const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    fetcher.mockRejectedValueOnce(new TypeError('offline'));
    act(() => result.current.applyPreset(PRESETS[2].scenarios));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.result?.result_id).toBe('saved');
    expect(result.current.scenarios[1].events[2].at_s).toBe(90);
    expect(result.current.stale).toBe(true);
    const failedRequest = requestOf(fetcher.mock.calls[1][1]);
    await act(async () => result.current.run());
    expect(requestOf(fetcher.mock.calls[2][1])).toEqual(failedRequest);
    expect(result.current.status).toBe('success');
  });
  it('retains last result on edit and failure, retries with the same request ID', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (_, init) => response(resultFixture(requestOf(init))));
    vi.stubGlobal('fetch', fetcher);
    const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    act(() => result.current.edit([{ ...result.current.scenarios[0], tau_on_s: 60 }]));
    expect(result.current.stale).toBe(true);
    fetcher.mockRejectedValueOnce(new TypeError('offline'));
    await act(async () => result.current.run());
    expect(result.current.status).toBe('error');
    expect(result.current.result?.result_id).toBe('test-result');
    expect(result.current.scenarios[0].tau_on_s).toBe(60);
    const failed = requestOf(fetcher.mock.calls[1][1]);
    await act(async () => result.current.run());
    const retry = requestOf(fetcher.mock.calls[2][1]);
    expect(retry).toEqual(failed);
    expect(result.current.stale).toBe(false);
  });
  it('ignores cancelled and superseded responses even if transport ignores abort', async () => {
    const pending: { resolve: (value: Response) => void; request: SimulationRequest; signal: AbortSignal }[] = [];
    vi.stubGlobal('fetch', vi.fn((_: unknown, init: RequestInit) => new Promise<Response>(resolve => pending.push({ resolve, request: requestOf(init), signal: init.signal as AbortSignal }))));
    const { result } = renderHook(useLab);
    act(() => result.current.cancel());
    expect(pending[0].signal.aborted).toBe(true);
    await act(async () => pending[0].resolve(response(resultFixture(pending[0].request, 'cancelled'))));
    expect(result.current.result).toBeNull();
    expect(result.current.status).toBe('cancelled');
    act(() => { void result.current.run(); });
    act(() => result.current.edit([{ ...result.current.scenarios[0], tau_on_s: 60 }]));
    act(() => { void result.current.run(); });
    await act(async () => pending[2].resolve(response(resultFixture(pending[2].request, 'new'))));
    await act(async () => pending[1].resolve(response(resultFixture(pending[1].request, 'old'))));
    expect(result.current.result?.result_id).toBe('new');
    expect(result.current.result?.canonical_input.scenarios[0].tau_on_s).toBe(60);
  });
  it('rejects empty numeric inputs without sending a replacement request', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (_, init) => response(resultFixture(requestOf(init))));
    vi.stubGlobal('fetch', fetcher);
    const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    act(() => result.current.edit([{ ...result.current.scenarios[0], tau_on_s: NaN }]));
    await act(async () => result.current.run());
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('error');
    expect(result.current.stale).toBe(true);
  });
  it('exposes a timeout, preserves a successful result, and ignores the late response', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (_, init) => response(resultFixture(requestOf(init), 'saved')));
    vi.stubGlobal('fetch', fetcher);
    const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('success'));
    let resolve!: (value: Response) => void;
    let request!: SimulationRequest;
    fetcher.mockImplementationOnce((_, init) => new Promise<Response>(done => { resolve = done; request = requestOf(init); }));
    vi.useFakeTimers();
    act(() => { void result.current.run(); });
    act(() => vi.advanceTimersByTime(15000));
    expect(result.current.status).toBe('error');
    expect(result.current.error).toContain('초과');
    expect(result.current.result?.result_id).toBe('saved');
    await act(async () => resolve(response(resultFixture(request, 'late'))));
    expect(result.current.result?.result_id).toBe('saved');
  });
  it('keeps a malformed response out of the UI and omits credentials and redirect handling', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('untrusted reply'));
    vi.stubGlobal('fetch', fetcher);
    const { result } = renderHook(() => useLab());
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toMatch(/^API 응답 형식/);
    expect(result.current.error).not.toContain('untrusted');
    expect(fetcher.mock.calls[0][1]).toMatchObject({ redirect: 'error', credentials: 'omit', referrerPolicy: 'origin' });
  });

  it('reports a server field error and rejects mismatched response identity', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({ detail: [{ loc: ['body', 'scenarios', 0, 'tau_on_s'], msg: 'must be at least 5', type: 'range' }] }, 422));
    vi.stubGlobal('fetch', fetcher);
    const { result } = renderHook(useLab);
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toContain('scenarios.0.tau_on_s');
    fetcher.mockImplementationOnce(async (_, init) => response({ ...resultFixture(requestOf(init)), request_id: 'wrong' }));
    await act(async () => result.current.run());
    expect(result.current.error).toContain('일치하지');
    expect(result.current.result).toBeNull();
  });
});
