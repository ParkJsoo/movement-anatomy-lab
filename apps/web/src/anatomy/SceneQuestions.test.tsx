import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SceneQuestions } from './SceneQuestions';
import { readAnswer } from './sceneAnswer';
import type { MotionClip, Study } from './motion';

const study = {
  id: 'leg', catalogSha256: 'a'.repeat(64), label: '들기', observation: '지지면 확인',
  phases: [{ label: '시작', explanation: '바닥' }, { label: '상승', explanation: '발끝', lessons: [{ id: 'action', prompt: '길이 변화' }] }],
  clips: ['서서', '앉아서'].map(label => ({ label, manifest: label, condition: label, manifestSha256: label })),
} as Study;
const clips = [{ structures: [{ id: 'leg', name: '다리' }] }, { structures: [] }] as unknown as [MotionClip, MotionClip];
const props = { study, clips, selected: 'leg', phase: 0, variant: 0 as const, compare: false, pause: vi.fn(), go: vi.fn() };
const target = { phase: 1, variant: 1, kind: 'phase', move: true };
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

function open() {
  fireEvent.click(screen.getByText('이 장면에 질문하기'));
}
function submit() {
  fireEvent.change(screen.getByLabelText('직접 질문'), { target: { value: '앉아서 상승' } });
  fireEvent.click(screen.getByRole('button', { name: '질문하기' }));
}

describe('scene questions', () => {
  it('keeps explanations available without a model and waits for confirmation', () => {
    vi.stubEnv('VITE_SCENE_MODEL', '');
    render(<SceneQuestions {...props} />); open();
    expect(screen.queryByLabelText('직접 질문')).toBeNull();
    fireEvent.click(screen.getByText('선택한 구조는?'));
    expect(screen.getByText(/별도 해부 설명/)).toBeTruthy();
    fireEvent.click(screen.getByText('두 조건이 어떻게 다른가요?'));
    expect(props.go).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(/장면 열기/));
    expect(props.go).toHaveBeenCalledWith({ kind: 'compare', variant: 0, phase: 0, move: true });
  });

  it('describes both sides of a paused comparison', () => {
    render(<SceneQuestions {...props} compare />); open();
    fireEvent.click(screen.getByText('지금 어떤 동작인가요?'));
    expect(screen.getByText('서서')).toBeTruthy();
    expect(screen.getByText('앉아서')).toBeTruthy();
    expect(screen.queryByText(/장면 열기/)).toBeNull();
  });

  it('rejects invalid targets and only opens lessons linked to that phase', () => {
    for (const item of [{ phase: 2 }, { variant: '1' }, { move: 1 }, { kind: 'limit' },
      { kind: 'structure', structure: 'leg' }, { kind: 'physiology', lesson: 'demand' }, { kind: 'physiology', lesson: 'toString' }]) {
      expect(() => readAnswer({ ...target, ...item }, study, clips)).toThrow();
    }
    expect(readAnswer({ ...target, kind: 'physiology', lesson: 'action' }, study, clips)).toHaveProperty('lesson', 'action');
  });

  it('aborts an old question on a phase change and never executes its late response', async () => {
    vi.stubEnv('VITE_SCENE_MODEL', '1');
    let finish!: (r: Response) => void;
    const fetch = vi.fn(() => new Promise<Response>(resolve => { finish = resolve; }));
    vi.stubGlobal('fetch', fetch);
    const app = render(<SceneQuestions {...props} />); open(); submit();
    const [, options] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(options.body))).toMatchObject({ study: 'leg', catalogSha256: 'a'.repeat(64), selected: 'leg', phase: 0 });
    app.rerender(<SceneQuestions {...props} phase={1} />);
    expect(options.signal?.aborted).toBe(true);
    finish(Response.json(target));
    await waitFor(() => expect(screen.queryByText(/장면 열기/)).toBeNull());
    expect(props.go).not.toHaveBeenCalled();
  });

  it('keeps an unsupported request on the original scene and shows available movements', async () => {
    vi.stubEnv('VITE_SCENE_MODEL', '1');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ kind: 'unsupported', move: false })));
    render(<SceneQuestions {...props} />); open(); submit();
    expect(await screen.findByText('상승 · 발끝')).toBeTruthy();
    expect(screen.queryByText(/장면 열기/)).toBeNull();
  });

  it('recovers from catalog mismatch without applying a move on its own', async () => {
    vi.stubEnv('VITE_SCENE_MODEL', '1');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockResolvedValueOnce(Response.json(target)));
    render(<SceneQuestions {...props} />); open(); submit();
    expect((await screen.findByRole('alert')).textContent).toContain('버전');
    submit();
    const button = await screen.findByText(/장면 열기/);
    expect(props.go).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(props.go).toHaveBeenCalledWith(target);
  });
});
