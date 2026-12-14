import { useCallback, useEffect, useRef, useState } from 'react';
import { assertStudyStructureNotes, hasPair, loadMotion, type ClipPair, type LoadedClips, type Study } from './motion';
import { errorMessage } from './useStudies';

type Show = (ready: LoadedClips) => void;
type Transfer = { controller: AbortController; pair: Promise<ClipPair>; users: number };

// Keep the original scene mounted while validating the other condition. A
// modal prevents edits to the frame, selection or camera behind a pending jump.
export function useStudyClips(study: Study, url: URL, initial: LoadedClips, pause: () => void) {
  const [clips, setClips] = useState(initial);
  const [request, setRequest] = useState<Show>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<AbortController | null>(null);
  const transfer = useRef<Transfer | null>(null);
  const missing = initial[0] ? 1 : 0;

  // Questions, direct manipulation and comparison may ask for the same file
  // concurrently. Only the last cancellation should stop the shared fetch.
  const loadPair = useCallback(async (signal: AbortSignal): Promise<ClipPair> => {
    signal.throwIfAborted();
    if (hasPair(initial)) return initial;
    if (!transfer.current) {
      const controller = new AbortController();
      const pair = loadMotion(study.clips[missing], url, controller.signal).then(other => {
        controller.signal.throwIfAborted();
        const ready: ClipPair = initial[0] ? [initial[0], other] : [other, initial[1]];
        assertStudyStructureNotes(study, ready);
        setClips(ready);
        return ready;
      }).catch(error => {
        if (transfer.current?.controller === controller) transfer.current = null;
        controller.abort();
        throw error;
      });
      transfer.current = { controller, pair, users:0 };
    }
    const shared = transfer.current;
    shared.users++;
    return new Promise<ClipPair>((resolve, reject) => {
      const cancel = () => {
        if (--shared.users === 0 && transfer.current === shared) {
          transfer.current = null;
          shared.controller.abort();
        }
        reject(signal.reason);
      };
      signal.addEventListener('abort', cancel, { once:true });
      shared.pair.then(resolve, reject).finally(() => {
        signal.removeEventListener('abort', cancel);
        if (!signal.aborted) shared.users--;
      });
    });
  }, [study, url, initial, missing]);

  useEffect(() => {
    if (!request) return;
    const modal = dialog.current!;
    if (!modal.open) modal.showModal();
    const controller = new AbortController();
    pending.current = controller;
    setError('');
    loadPair(controller.signal).then(pair => {
      if (controller.signal.aborted) return;
      setRequest(undefined);
      request(pair);
    }).catch(cause => {
      if (controller.signal.aborted) return;
      controller.abort();
      setError(errorMessage(cause));
    });
    return () => {
      controller.abort();
      pending.current = null;
    };
  }, [request, attempt, loadPair]);

  function show(target: 0 | 1 | 'both', apply: Show) {
    if (hasPair(clips) || (target !== 'both' && clips[target])) return apply(clips);
    pause();
    setError('');
    setRequest(() => apply);
  }
  function cancel() {
    pending.current?.abort();
    setRequest(undefined);
  }
  const loading = request && <dialog ref={dialog} className="topic-modal"
    style={{width:'min(400px, 94vw)', height:'fit-content', borderRadius:14}}
    aria-label="다른 조건 불러오기" onCancel={cancel}>
    {error ? <p role="alert">{study.clips[missing].label} 조건을 열 수 없습니다. {error}</p>
      : <p role="status">{study.clips[missing].label}의 3D 자료 확인 중…</p>}
    <div className="motion-controls">
      {error && <button onClick={() => setAttempt(n => n+1)}>다른 조건 다시 불러오기</button>}
      <button onClick={cancel}>취소</button>
    </div>
  </dialog>;
  return { clips, show, loadPair, loading };
}
