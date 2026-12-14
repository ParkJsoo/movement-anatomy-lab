import { useEffect, useRef, useState } from 'react';
import type { LoadedClips, Study } from './motion';
import { LESSONS, PHYSIOLOGY_SOURCES } from './physiology';
import { sceneGuide } from './sceneGuide';
import { DemandText, StructureText } from './GuideText';
import { readAnswer, type Answer, type SceneTarget } from './sceneAnswer';

const concepts = {
  action: '힘을 내는 근섬유가 짧아지면 단축성, 길어지면 신장성, 길이가 거의 일정하면 등척성 수축입니다. 내려갈 때에도 늘어나면서 속도를 조절할 수 있습니다. 관절 방향이나 힘줄을 포함한 겉모양만으로 특정 근섬유의 길이 변화를 확정할 수 없습니다.',
  sarcomere: '골격근을 이루는 근섬유 안에 근원섬유가 있고, 그 안에 근절이 반복됩니다. 근절은 두 Z선 사이입니다. 가는 액틴과 굵은 미오신이 서로 미끄러지며 근절이 짧아질 때 두 Z선이 가까워집니다. 필라멘트 자체 길이는 유지됩니다. ATP가 미오신에 결합하면 액틴과의 연결이 풀립니다. 가교 그림의 시간은 운동 단계와 동기화되지 않습니다.',
  demand: '멈춰 있어도 자세를 유지하려면 힘이 필요할 수 있습니다. 같은 자세라도 손을 받쳐 주거나 외부 저항을 바꾸면 필요한 힘이 달라질 수 있습니다. 하나의 운동신경세포와 그 지배를 받는 근섬유들이 운동단위입니다. 참여하는 운동단위 수와 신호 빈도로 힘을 조절합니다.',
};

type Props = {
  study: Study; clips: LoadedClips; variant: 0 | 1; phase: number;
  loadPair?: (signal: AbortSignal) => Promise<LoadedClips>;
  selected: string | null; compare: boolean; pause: () => void; go: (target: SceneTarget, keepComparison?: boolean) => void;
};

function Explanation({ answer, study, clips, selected, go, compare }: Pick<Props, 'compare' | 'study' | 'clips' | 'go' | 'selected'> & { answer: Answer }) {
  if (answer.kind === 'limit') return <p>이 모형으로는 근활성도나 힘의 크기, 원반 내부 압력, 부상 위험, 개인의 지구력이나 운동 복귀 가능 여부와 효과를 판단할 수 없습니다. 색은 선택 표시입니다. 실제 근전도 파형을 추출할 수 없습니다. 개인의 진단이나 운동 처방은 제공하지 않습니다.</p>;
  if (!('phase' in answer)) return <>
    <p>요청한 대상을 확인하지 못했습니다. 삭제되거나 버전이 다른 장면은 대신 열 수 없습니다.</p>
    <strong>선택할 수 있는 두 조건</strong>
    {study.clips.map(c => <p key={c.manifest}><b>{c.label}</b> · 동작 전체 · {c.condition}</p>)}
    <p>단계 · {study.phases.map(p => p.label).join(' → ')}</p>
    <p>위 이름을 쓰거나 구조를 선택한 다음 다시 질문해 주세요.</p>
  </>;
  const phase = study.phases[answer.phase];
  const clip = study.clips[answer.variant];
  const structure = answer.kind === 'structure' ? clips[answer.variant]?.structures.find(s => s.id === answer.structure) : null;
  const both = answer.kind === 'compare' || compare;
  const linkedId = structure?.id ?? (both || clips[answer.variant]?.structures.some(s => s.id === selected) ? selected : null);
  const guide = sceneGuide(study, answer.variant, answer.phase, both, linkedId);
  const lesson = answer.kind === 'physiology' ? answer.lesson : null;
  const label = [guide.scope, phase.label,
    structure?.name, lesson && LESSONS[lesson]].filter(Boolean).join(' · ');
  return <>
    <strong>{label}</strong>
    {answer.move && <button onClick={() => go(answer, compare)}>장면 열기 · {label}</button>}
    {lesson ? <>
      {lesson === 'demand' && <DemandText items={guide.demand} />}
      <p>{concepts[lesson]}</p>
      <p>일반 생리 원리입니다. 이 장면에서 측정한 값은 없습니다.</p>
      {lesson === 'sarcomere' && <a href={PHYSIOLOGY_SOURCES.muscle} target="_blank" rel="noreferrer">OpenStax · 근육 구조</a>}
      <a href={lesson === 'sarcomere' ? PHYSIOLOGY_SOURCES.contraction : PHYSIOLOGY_SOURCES.tension}
        target="_blank" rel="noreferrer">OpenStax · {LESSONS[lesson]}</a>
    </> : <>
      <StructureText guide={guide} />
      {structure && !guide.note && <p>이 단계에는 이 구조의 별도 해부 설명이 없습니다. 위치는 3D에서 확인할 수 있습니다.</p>}
      {guide.explanation && <p>{guide.explanation}</p>}
      {(both ? study.clips : [clip]).map(c =>
        <p key={c.manifest}><b>{c.label}</b> · 동작 전체 · {c.condition}</p>)}
      {guide.overview && <p className="answer-observation">{guide.overview}</p>}
    </>}
    <small>장면 자료 · {study.label} / {phase.label}</small>
  </>;
}

export function SceneQuestions({ study, clips, loadPair, variant, phase, selected, compare, pause, go }: Props) {
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState<{ key: string; answer: Answer; local: boolean }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const panel = useRef<HTMLDetailsElement>(null);
  const key = JSON.stringify([study.id, variant, phase, selected, compare]);
  const structure = clips[variant]?.structures.find(s => s.id === selected);
  function reset() {
    pending.current?.abort();
    pending.current = null;
    setBusy(false); setResponse(undefined); setError('');
  }
  useEffect(() => {
    reset();
    return () => pending.current?.abort();
  }, [key]);

  function quick(answer: Answer) {
    pause(); reset();
    setResponse({ key, answer, local: false });
  }
  async function ask() {
    pause(); reset(); setBusy(true);
    const controller = new AbortController();
    pending.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    try {
      const result = await fetch('/v1/anatomy/questions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        redirect: 'error', referrerPolicy: 'no-referrer', credentials: 'omit',
        body: JSON.stringify({ study: study.id, catalogSha256: study.catalogSha256, manifests: study.clips.map(c => c.manifestSha256),
          variant, phase, selected, compare, question: question.trim() }),
      });
      if (result.status === 409) throw new Error('장면 버전이 다릅니다. 자료를 새로 불러오세요.');
      if (result.status === 429) throw new Error('다른 질문을 처리 중입니다. 잠시 후 다시 시도하세요.');
      if (!result.ok) throw new Error();
      const value = await result.json();
      controller.signal.throwIfAborted();
      // A phase answer also describes the selected structure if it exists on that side.
      const needsStructure = value?.kind === 'structure' || (value?.kind === 'phase' && selected &&
        Number.isInteger(value.phase) && study.phases[value.phase]?.structureNotes?.some(note => note.structureId === selected));
      const available = needsStructure && (value.variant === 0 || value.variant === 1) && !clips[value.variant] && loadPair
        ? await loadPair(controller.signal) : clips;
      const answer = readAnswer(value, study, available);
      if (pending.current === controller && !controller.signal.aborted) setResponse({ key, answer, local: true });
    } catch (e) {
      if (pending.current === controller) setError(e instanceof Error && e.constructor === Error
        && e.message ? e.message : '모델에 연결할 수 없습니다. 위의 질문을 선택하거나 다시 시도하세요.');
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === controller) { pending.current = null; setBusy(false); }
    }
  }

  // Direct questions can name one condition, even the one driving comparison playback.
  const answer = response?.answer;
  const keepComparison = compare && !!answer && 'variant' in answer && (!response.local ||
    (!answer.move && answer.scope !== 'single' && answer.variant === variant));

  return <details className="scene-questions" ref={panel} onToggle={event => {
    if (event.target !== event.currentTarget) return;
    if (event.currentTarget.open) pause();
    else reset();
  }}>
    <summary>이 장면에 질문하기 <span>{study.phases[phase].label}{structure && ' · ' + structure.name}</span></summary>
    <div className="motion-controls">
      <button onClick={() => quick({ kind: compare ? 'compare' : 'phase', variant, phase, move: false })}>지금 어떤 동작인가요?</button>
      {structure && <button onClick={() => quick({ kind: 'structure', variant, phase, structure: structure.id, move: false })}>선택한 구조는?</button>}
      <button onClick={() => quick({ kind: 'compare', variant, phase, move: true })}>두 조건이 어떻게 다른가요?</button>
      {study.phases[phase].lessons?.map(link => <button key={link.id} onClick={() =>
        quick({ kind: 'physiology', variant, phase, lesson: link.id, move: true })}>{link.prompt}</button>)}
    </div>
    {import.meta.env.VITE_SCENE_MODEL === '1' && <form onSubmit={e => { e.preventDefault(); if (question.trim() && !busy) void ask(); }}>
      <label>직접 질문<input type="text" autoComplete="off" maxLength={280} value={question} readOnly={busy}
        placeholder={(study.phases[1] ?? study.phases[0]).label + ' 단계로 이동해 줘'} onChange={e => { reset(); setQuestion(e.target.value); }} /></label>
      {busy ? <button type="button" onClick={reset}>질문 취소</button> : <button disabled={!question.trim()}>질문하기</button>}
      <small>실험 기능 · Qwen3 4B와 규칙으로 자료를 찾습니다. 열기 전에 대상과 단계를 확인하세요. 개인정보는 입력하지 마세요.</small>
    </form>}
    {busy && <p role="status">현재 장면의 설명을 찾고 있습니다…</p>}
    {error && <p role="alert">{error}</p>}
    {response?.key === key && <div className="scene-answer" role="status">
      <small>{response.local ? '로컬 모델로 찾은 자료' : '바로 보는 설명'}</small>
      <Explanation selected={selected} compare={keepComparison} answer={response.answer} study={study} clips={clips} go={(target, keepComparison) => {
        if (panel.current) {
          panel.current.open = false;
          panel.current.querySelector('summary')?.focus({ preventScroll: true });
        }
        if (keepComparison) go(target, true);
        else go(target);
      }} />
    </div>}
  </details>;
}
