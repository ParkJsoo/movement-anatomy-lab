import type { SceneGuide } from './sceneGuide';
import { DemandText } from './GuideText';
import { useEffect, useRef, useState } from 'react';
import { LESSONS, PHYSIOLOGY_SOURCES, type LessonLink } from './physiology';
import './physiology.css';

const actions = [
  { name: '단축성', change: '길이가 줄어듦', description: '힘을 내고 있는 근섬유가 짧아집니다. 예를 들어, 저항을 이기면서 관절을 움직일 때 일어날 수 있습니다.' },
  { name: '등척성', change: '길이가 거의 일정함', description: '힘을 내고 있는 근섬유의 길이가 거의 유지됩니다. 일정한 자세를 지킬 때도 힘이 필요할 수 있습니다.' },
  { name: '신장성', change: '길이가 늘어남', description: '힘을 내고 있는 근섬유가 늘어납니다. 외부 하중에 의해 움직이는 관절의 속도를 제어할 때 일어날 수 있습니다.' },
];
const levels = [
  { name: '근육', description: '골격근에는 근섬유들이 묶여 있습니다. 근육의 힘은 연결 조직과 힘줄을 거쳐 뼈에 전달될 수 있습니다.' },
  { name: '근섬유', description: '근섬유 하나는 길쭉한 근육 세포입니다. 그 안에 여러 근원섬유가 들어 있습니다.' },
  { name: '근원섬유', description: '근원섬유 안에는 같은 기본 구조인 근절이 길이 방향으로 반복됩니다.' },
  { name: '근절', description: '근절은 두 Z선 사이입니다. 얇은 액틴 필라멘트는 Z선 쪽에 묶여 있고 굵은 미오신 필라멘트는 가운데에 놓여 있습니다.' },
];
const steps = [
  { name: '결합 부위 열기', explanation: '칼슘이 트로포닌에 결합하면 트로포미오신의 위치가 바뀌어 액틴의 결합 부위가 드러납니다.' },
  { name: '가교 결합', explanation: '미오신 머리가 액틴에 붙습니다. 이 연결을 가교라고 합니다.' },
  { name: '당기기', explanation: '미오신 머리가 기울며 액틴을 근절 가운데로 당깁니다. 이 예에서 두 Z선이 가까워지고 필라멘트의 길이는 일정합니다.' },
  { name: '분리와 준비', explanation: 'ATP가 미오신에 결합하면 가교가 분리됩니다. ATP 가수분해는 미오신 머리를 다음 결합이 가능한 상태로 준비시킵니다.' },
];

function Source({ url, children }: { url: string; children: string }) {
  return <p className="physiology-source"><a href={url} target="_blank" rel="noreferrer">{children} (새 탭)</a></p>;
}

function MuscleAction() {
  return <>
    <p>근육이 힘을 내는 동안 근섬유 길이가 어떻게 변하는지에 따라 세 가지로 설명할 수 있습니다.</p>
    <dl>{actions.map(action => <div key={action.name}><dt>{action.name} · {action.change}</dt><dd>{action.description}</dd></div>)}</dl>
    <p className="physiology-limit">자세가 멈춰도 관절 각도만으로는 근섬유 길이가 일정했는지 알 수 없습니다. 근육과 힘줄을 합친 길이 역시 근섬유만의 길이와 다르게 변할 수 있습니다.</p>
    <Source url={PHYSIOLOGY_SOURCES.tension}>출처 · OpenStax, 신경 조절과 근긴장</Source>
  </>;
}

function Sarcomere() {
  const [level, setLevel] = useState(0);
  const [step, setStep] = useState(0);
  return <>
    <div className="motion-controls" aria-label="관찰할 크기">{levels.map((item, index) => <button key={item.name}
      aria-pressed={level === index} onClick={() => setLevel(index)}>{item.name}</button>)}</div>
    <p>{levels[level].description}</p>
    {level === 3 && <>
      <div className="physiology-diagram">
        <h3>필라멘트 활주 도식</h3>
        <div className="physiology-sarcomere" data-short={step >= 2} data-attached={step === 1 || step === 2} aria-hidden="true">
          <div className="thin left" /><div className="thick" /><div className="thin right" />
          <div className="disc left" /><div className="disc right" />
          <div className="bridge left" /><div className="bridge right" />
        </div>
        <p><span className="thin-label">얇은 선 · 액틴</span> <span className="thick-label">굵은 선 · 미오신</span> <span>양끝 세로선 · Z선</span> <span>가운데 짧은 연결선 · 가교</span></p>
      </div>
      <div className="motion-controls" aria-label="가교의 각 단계">{steps.map((item, index) => <button key={item.name}
        aria-pressed={step === index} onClick={() => setStep(index)}>{item.name}</button>)}</div>
      <p>{steps[step].explanation}</p>
    </>}
    <p className="physiology-limit">한 근절의 원리를 보여 주는 개념 그림입니다. 그림의 크기와 단계 시점은 도식용입니다. 운동 영상과 독립적으로 조작합니다.</p>
    <Source url={PHYSIOLOGY_SOURCES.muscle}>출처 · OpenStax, 골격근 구조</Source>
    <Source url={PHYSIOLOGY_SOURCES.contraction}>출처 · OpenStax, 근섬유 수축과 이완</Source>
  </>;
}

function ForceDemand() {
  const [resistance, setResistance] = useState(false);
  return <>
    <p>별도의 팔꿈치 예를 살펴봅니다. 팔꿈치를 굽힌 채 아래팔을 수평으로 유지하고 받침은 없다고 가정해 보세요. 손에 든 물체의 무게가 작용하는 수직선은 팔꿈치 앞을 지납니다.</p>
    <div className="motion-controls" aria-label="가상 저항 조건">
      <button aria-pressed={!resistance} onClick={() => setResistance(false)}>빈손</button>
      <button aria-pressed={resistance} onClick={() => setResistance(true)}>손에 물체</button>
    </div>
    <p>{resistance ? '물체 무게가 아래팔과 손의 무게에 더해집니다. 팔꿈치가 굽힌 자세를 계속 유지하려면 바깥에서 펴려는 작용을 더 크게 상쇄해야 합니다.'
      : '빈손 상태에서도 아래팔과 손의 무게는 아래로 작용합니다. 붙잡아 주는 받침이 없으면 자세 유지에 힘이 필요합니다.'}</p>
    <p>운동단위는 하나의 운동신경세포와 그 신호를 받는 근섬유들입니다. 신경계는 참여하는 운동단위와 신호 빈도를 조절해 근육이 내는 힘을 바꿀 수 있습니다.</p>
    <p className="physiology-limit">이 예에서는 자세와 지지를 고정하고 아래로 작용하는 저항만 바꿨습니다. 화면의 각도와 색으로 특정 근육의 힘, 동원된 운동단위 수나 근활성도를 측정할 수 없습니다.</p>
    <Source url={PHYSIOLOGY_SOURCES.tension}>출처 · OpenStax, 신경 조절과 근긴장</Source>
  </>;
}

type LessonPhase = { label: string; links: LessonLink[]; demand: SceneGuide['demand'] };

export function PhysiologyLessons({ links, phase, selected, pause, request, demand, onReturn, otherPhases = [] }: {
  otherPhases?: LessonPhase[];
  onReturn?: () => void;
  demand?: SceneGuide['demand'];
  request?: LessonLink | null;
  links: LessonLink[]; phase: string; selected?: string; pause: () => void;
}) {
  const [active, setActive] = useState<{ link: LessonLink; source?: LessonPhase } | null>(null);
  const lesson = active?.link;
  useEffect(() => {
    if (request) {
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setActive({ link: request });
    }
  }, [request]);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!lesson || !dialog.current) return;
    if (!dialog.current.open) dialog.current.showModal();
    heading.current?.focus();
  }, [active]);
  function choices(items: LessonLink[], source?: LessonPhase) {
    return <div className="motion-controls">{items.map(link => <button key={link.id} onClick={event => {
      trigger.current = event.currentTarget;
      pause();
      setActive({ link, source });
    }}>{source && source.label + ' · '}{LESSONS[link.id]}</button>)}</div>;
  }
  return <div className="physiology-entry">
    {links.length ? <>
      <h3>이 단계에서 살펴볼 생리</h3>
      {choices(links)}
    </> : otherPhases.length > 0 && <details className="other-lessons" onToggle={event => {
      if (event.currentTarget.open) pause();
    }}>
      <summary>다른 단계의 생리 설명</summary>
      <p>이 단계에는 연결된 설명이 없습니다. 현재 자세를 유지한 채 다른 단계의 설명을 볼 수 있습니다.</p>
      {otherPhases.map((source, index) => <div key={index}>{choices(source.links, source)}</div>)}
    </details>}
    <dialog className="physiology-dialog" ref={dialog} onClose={event => {
      if (event.currentTarget.open) return;
      setActive(null);
      if (event.currentTarget.returnValue === 'scene' && onReturn) onReturn();
      else trigger.current?.focus();
      event.currentTarget.returnValue = '';
    }}
      aria-labelledby="physiology-title">
      {lesson && <>
        <h2 tabIndex={-1} ref={heading} id="physiology-title">{LESSONS[lesson.id]}</h2>
        <p className="physiology-context">{active.source && '멈춘 장면 · '}{phase}{selected ? ` · ${selected}` : ''}</p>
        {active.source && <p className="lesson-origin">설명 기준 · {active.source.label} 단계</p>}
        <p>{lesson.prompt}</p>
        {lesson.id === 'action' && <MuscleAction />}
        {lesson.id === 'sarcomere' && <Sarcomere />}
        {lesson.id === 'demand' && <><DemandText items={active.source?.demand ?? demand} /><ForceDemand /></>}
        <form method="dialog"><button value="scene">운동 장면으로 돌아가기</button></form>
      </>}
    </dialog>
  </div>;
}
