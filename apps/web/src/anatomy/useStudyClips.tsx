import { useCallback, useEffect, useRef, useState } from 'react';
import { assertStudyStructureNotes, loadMotion, type LoadedClips, type MotionClip, type Study } from './motion';
import { errorMessage } from './useStudies';

type Show = (ready: MotionClip[]) => void;
type Transfer = { controller: AbortController; pair: Promise<LoadedClips>; users: number };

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
  const first = clips[0];

  // The question panel and the condition switch may ask for the same file
  // concurrently. Only the last cancellation should stop the shared fetch.
  const loadPair = useCallback(async (signal: AbortSignal) => {
    signal.throwIfAborted();
    if (!transfer.current) {
      const controller = new AbortController();
      const pair = loadMotion(study.clips[1], url, controller.signal).then(other => {
        controller.signal.throwIfAborted();
        const ready: LoadedClips = [first, other];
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
    return new Promise<LoadedClips>((resolve, reject) => {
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
  }, [study, url, first]);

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

  function show(needsPair: boolean, apply: Show) {
    if (!needsPair || clips.length === 2) return apply(clips);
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
    {error ? <p role="alert">{error}</p> : <p role="status">{study.clips[1].label}의 3D 자료 확인 중…</p>}
    <div className="motion-controls">
      {error && <button onClick={() => setAttempt(n => n+1)}>다른 조건 다시 불러오기</button>}
      <button onClick={cancel}>취소</button>
    </div>
  </dialog>;
  return { clips, show, loadPair, loading };
}
