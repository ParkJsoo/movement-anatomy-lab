import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { type MotionClip, type Study, loadMotion } from './motion';
import { SceneQuestions } from './SceneQuestions';
import { useStudyClips } from './useStudyClips';

vi.mock('./motion', async original => ({ ...await original<typeof import('./motion')>(), loadMotion:vi.fn() }));
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

const catalog = new URL('https://example.com/catalog.json');
const study = {
  id:'test', label:'팔꿈치 굽힘', phases:[{ label:'시작', explanation:'고정된 위팔' }],
  clips:['손바닥 위','엄지 위'].map(label => ({ label, manifestSha256:label })),
} as Study;
const first = {structures:[{id:'A',name:'자뼈'}]} as MotionClip;
const second = {structures:[{id:'B',name:'노뼈'}]} as MotionClip;
const answer = {kind:'structure', phase:0, variant:1, move:true, structure:'B'};

it('질문 결과가 다른 조건의 구조를 가리킬 때 그 자료부터 확인하고 같은 조건은 다시 받지 않는다', async () => {
  vi.stubEnv('VITE_SCENE_MODEL', '1');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(answer))
    .mockResolvedValueOnce(Response.json({...answer, structure:'A'})));
  vi.mocked(loadMotion).mockResolvedValue(second);
  const go = vi.fn();
  const pause = vi.fn();
  function Player() {
    const { clips, loadPair } = useStudyClips(study, catalog, [first], pause);
    return <SceneQuestions study={study} clips={clips} loadPair={loadPair} variant={0} phase={0} selected={null}
      compare={false} pause={pause} go={go} />;
  }
  render(<Player />);
  fireEvent.click(screen.getByText('이 장면에 질문하기'));
  fireEvent.change(screen.getByLabelText('직접 질문'), {target:{value:'다른 조건에서 노뼈는?'}});
  expect(loadMotion).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name:'질문하기'}));
  expect(await screen.findByRole('button', {name:/장면 열기 · 엄지 위 · 시작 · 노뼈/})).toBeVisible();
  expect(loadMotion).toHaveBeenCalledWith(study.clips[1], catalog, expect.any(AbortSignal));
  expect(go).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name:'질문하기'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('자료에 없는 요청');
  expect(loadMotion).toHaveBeenCalledTimes(1);
});

it.each([0,1])('질문과 비교의 요청을 공유하며 %i번을 취소해도 나머지는 완료한다', async cancel => {
  let finish!: (value: MotionClip) => void;
  vi.mocked(loadMotion).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const { result } = renderHook(() => useStudyClips(study, catalog, [first], vi.fn()));
  const agents = [new AbortController(), new AbortController()];
  const requests = agents.map(agent => result.current.loadPair(agent.signal));
  expect(loadMotion).toHaveBeenCalledTimes(1);
  agents[cancel].abort();
  await expect(requests[cancel]).rejects.toMatchObject({name:'AbortError'});
  expect(vi.mocked(loadMotion).mock.calls[0][2].aborted).toBe(false);
  await act(async () => {
    finish(second);
    await expect(requests[1-cancel]).resolves.toEqual([first,second]);
  });
  expect(result.current.clips).toEqual([first,second]);
});

it('모든 요청이 취소되면 전송을 중지하고 늦은 실패가 재시도를 지우지 않는다', async () => {
  let fail!: (error: Error) => void;
  vi.mocked(loadMotion).mockImplementationOnce(() => new Promise((_,reject) => { fail = reject; }))
    .mockResolvedValueOnce(second);
  const { result } = renderHook(() => useStudyClips(study, catalog, [first], vi.fn()));
  const agents = [new AbortController(), new AbortController()];
  const requests = agents.map(agent => result.current.loadPair(agent.signal));
  agents.forEach(agent => agent.abort());
  expect(vi.mocked(loadMotion).mock.calls[0][2].aborted).toBe(true);
  await Promise.allSettled(requests);
  await act(async () => {
    const retry = result.current.loadPair(new AbortController().signal);
    fail(new Error('늦은 실패'));
    await expect(retry).resolves.toEqual([first,second]);
  });
  await expect(result.current.loadPair(new AbortController().signal)).resolves.toEqual([first,second]);
  expect(loadMotion).toHaveBeenCalledTimes(2);
});

it('두 번째 조건에서 시작한 질문은 첫 번째 파일을 검증하고 원래 순서로 재사용한다', async () => {
  vi.stubEnv('VITE_SCENE_MODEL', '1');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...answer, variant: 0, structure: 'A' })));
  vi.mocked(loadMotion).mockResolvedValueOnce(first);
  function Player() {
    const { clips, loadPair } = useStudyClips(study, catalog, [undefined, second], vi.fn());
    return <SceneQuestions study={study} clips={clips} loadPair={loadPair} variant={1} phase={0}
      selected={null} compare={false} pause={vi.fn()} go={vi.fn()} />;
  }
  render(<Player />);
  fireEvent.click(screen.getByText('이 장면에 질문하기'));
  fireEvent.change(screen.getByLabelText('직접 질문'), { target: { value: '손바닥 위에서 자뼈는?' } });
  fireEvent.click(screen.getByRole('button', { name: '질문하기' }));
  expect(await screen.findByRole('button', { name: /장면 열기 · 손바닥 위 · 시작 · 자뼈/ })).toBeVisible();
  expect(loadMotion).toHaveBeenCalledTimes(1);
  expect(loadMotion).toHaveBeenCalledWith(study.clips[0], catalog, expect.any(AbortSignal));
});

it('두 번째 조건에서 첫 자료의 구조 검증이 실패해도 원래 클립을 유지한다', async () => {
  const wrong = { ...first, structures: [{ ...first.structures[0], id: 'B', layer: 'deep' as const }] };
  vi.mocked(loadMotion).mockResolvedValueOnce(wrong).mockResolvedValueOnce(first);
  const { result } = renderHook(() => useStudyClips(study, catalog, [undefined, second], vi.fn()));
  await expect(result.current.loadPair(new AbortController().signal)).rejects.toThrow(/표시층/);
  expect(result.current.clips).toEqual([undefined, second]);
  await act(async () => {
    await expect(result.current.loadPair(new AbortController().signal)).resolves.toEqual([first, second]);
  });
  expect(result.current.clips).toEqual([first, second]);
});

it('다른 조건의 단계 답변에서도 현재 선택한 구조의 관찰과 출처를 처음부터 확인한다', async () => {
  vi.stubEnv('VITE_SCENE_MODEL', '1');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ kind: 'phase', phase: 0, variant: 1, move: true })));
  const noted: Study = {
    ...study,
    phases: [{ ...study.phases[0], structureNotes: [{ structureId: 'A', anatomy: '공통 위치',
      observation: '비교 관찰', reference: { label: '공통 출처', url: 'https://example.com' } }] }],
    clips: [study.clips[0], { ...study.clips[1], guide: { observation: '엄지 위',
      phases: [{ label: '시작', explanation: '시작 자세', observations: { A: '엄지 위 자뼈 관찰' } }] } }],
  };
  vi.mocked(loadMotion).mockResolvedValueOnce(first);
  const go = vi.fn();
  function Player() {
    const { clips, loadPair } = useStudyClips(noted, catalog, [first], vi.fn());
    return <SceneQuestions study={noted} clips={clips} loadPair={loadPair} variant={0} phase={0}
      selected="A" compare={false} pause={vi.fn()} go={go} />;
  }
  render(<Player />);
  fireEvent.click(screen.getByText('이 장면에 질문하기'));
  fireEvent.change(screen.getByLabelText('직접 질문'), { target: { value: '엄지 위 시작으로 이동' } });
  fireEvent.click(screen.getByRole('button', { name: '질문하기' }));
  expect(await screen.findByText('엄지 위 자뼈 관찰')).toBeVisible();
  fireEvent.click(screen.getByText('일반 해부와 출처'));
  expect(screen.getByRole('link', { name: /공통 출처/ })).toHaveAttribute('href', 'https://example.com');
  expect(go).not.toHaveBeenCalled();
});
