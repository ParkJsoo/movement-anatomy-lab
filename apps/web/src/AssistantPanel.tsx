import { useEffect, useRef, useState, type RefObject } from 'react';
import { MessageSquare, ArrowRight } from 'lucide-react';
import type { useLab } from './useLab';

const examples = [
  '다른 조건은 유지하고 운동 종료를 90초로 바꿔줘',
  '상승 시간상수를 60초로 바꿔서 비교해줘',
];

export function AssistantPanel({ lab, onApplied, panelRef }: { lab: ReturnType<typeof useLab>; onApplied: (index: number) => void; panelRef: RefObject<HTMLDetailsElement | null> }) {
  const [prompt, setPrompt] = useState('');
  const previewRef = useRef<HTMLParagraphElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { assistant } = lab;
  const applied = ['executing', 'execution-error', 'done'].includes(assistant.status);
  const busy = assistant.status === 'planning' || lab.status === 'running';
  const reviewing = assistant.status === 'ready' || applied;
  useEffect(() => {
    const panel = panelRef.current;
    const bounds = panel?.getBoundingClientRect();
    // A delayed reply must not pull someone back from the result or another control.
    if (assistant.status === 'ready' && window.matchMedia('(max-width: 650px)').matches
      && panel?.open && panel.contains(document.activeElement) && bounds && bounds.top < innerHeight && bounds.bottom > 0) {
      previewRef.current?.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [assistant.status, panelRef]);
  const editRequest = () => {
    lab.clearAssistant();
    // The composer becomes visible after the state update.
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const setRequest = (text: string) => { setPrompt(text); lab.clearAssistant(); };
  const apply = () => {
    const plan = assistant.plan;
    const index = plan?.proposed_input?.scenarios.findIndex(s => s.id === plan.changes.at(-1)?.scenario_id) ?? 0;
    if (lab.applyAssistant()) onApplied(Math.max(0, index));
  };
  return <details ref={panelRef} className={`assistant-panel ${reviewing ? 'reviewing' : ''}`}>
    <summary><MessageSquare size={15} aria-hidden="true" /><b>말로 조건 바꾸기</b><span>오프라인 조수</span></summary>
    <div className="assistant-body">
      <div className="assistant-compose">
      <p className="assistant-intro">정해진 표현으로 조건을 바꿉니다. 외부 AI 연결 없이 작동합니다.</p>
      <div className="assistant-examples" aria-label="실험 요청 예시">{examples.map((example, index) => <button key={example} type="button" onClick={() => setRequest(example)} disabled={busy}>{index === 0 ? '90초에 운동 중단' : '반응 속도 비교'}<ArrowRight size={12} aria-hidden="true" /></button>)}</div>
      <form onSubmit={event => {
        event.preventDefault();
        if (window.matchMedia('(max-width: 650px)').matches) panelRef.current?.querySelector('summary')?.focus({ preventScroll: true });
        void lab.requestPlan(prompt);
      }}>
        <label htmlFor="experiment-request">어떤 조건을 바꿔볼까요?</label>
        <textarea ref={inputRef} id="experiment-request" value={prompt} onChange={event => setRequest(event.target.value)} maxLength={500} rows={3} placeholder="조건 A의 상승 시간상수를 1분으로 바꿔줘" />
        <p className="assistant-help">한 번에 한 항목: 상승·하강 시간상수, 운동 시작·종료, 관찰시간, 표본 간격. 두 조건이 있으면 A 또는 B를 적어 주세요.</p>
        <button className="assistant-request-button" type="submit" disabled={!prompt.trim() || busy}>변경안 확인</button>
        {assistant.status === 'planning' && <button type="button" className="text-button" onClick={lab.clearAssistant}>요청 취소</button>}
      </form>
      </div>
      <div className="assistant-feedback" aria-live="polite">
        {assistant.status === 'planning' && <p>변경안을 확인하고 있습니다…</p>}
        {assistant.error && <p className="assistant-error">{assistant.error}</p>}
        {assistant.plan && <>
          <p ref={previewRef} tabIndex={-1}>{applied ? '입력에 적용한 변경입니다.' : assistant.status === 'ready' ? '바뀌는 조건을 확인하세요.' : assistant.plan.message}</p>
          {assistant.plan.changes.length > 0 && <ul aria-label={applied ? '적용된 조건 변경' : '제안된 조건 변경'}>{assistant.plan.changes.map((change, index) => <li key={`${change.scenario_id}-${change.field}-${index}`}><b>조건 {assistant.plan!.proposed_input?.scenarios.findIndex(s => s.id === change.scenario_id) === 1 ? 'B' : 'A'} · {change.label}</b><span>{change.before} → {change.after}</span></li>)}</ul>}
          {assistant.status === 'ready' && <><p className="assistant-help">아직 적용하지 않았습니다. 목록에 없는 조건은 유지됩니다.</p><button type="button" className="primary-button" onClick={apply}>적용하고 계산</button></>}
        </>}
        {assistant.status === 'executing' && <p>변경 조건으로 계산 중입니다. 결과가 나오면 그래프와 해석이 함께 바뀝니다.</p>}
        {assistant.status === 'execution-error' && <p>계산을 완료하지 못했습니다. 변경 조건은 입력 폼에 남아 있으며, 결과 영역에서 다시 실행할 수 있습니다.</p>}
        {assistant.status === 'done' && assistant.resultId === lab.result?.result_id && <p className="assistant-success">조건을 바꿔 계산했습니다. 그래프에서 곡선이 어떻게 달라졌는지 살펴보세요.</p>}
        {(assistant.status === 'clarify' || assistant.status === 'unsupported') && <p className="assistant-help">조건과 기존 계산 결과는 변경하지 않았습니다. 요청을 구체적으로 다시 입력해 주세요.</p>}
        {reviewing && <button type="button" className="mobile-assistant-edit text-button" disabled={busy} onClick={editRequest}>{applied ? '새 요청 작성' : '요청 수정'}</button>}
      </div>
    </div>
  </details>;
}
