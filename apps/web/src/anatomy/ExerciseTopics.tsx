import { LicenseLink } from '../LicenseLink';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ConditionGuide } from './ConditionGuide';
import { conditions, directConditionFor, type Condition } from './conditions';
import type { Study } from './motion';
import './atlas.css';

function includesStructure(topic: Condition, id: string | null) {
  // The exercise uses the UM patellar ligament. The guide draws its own surface.
  return topic.structures.includes(id ?? '') || (topic.id === 'patellar' && id === 'UM_ligament');
}

export function relatedTopics(study: Pick<Study, 'bodyAreas'> & Partial<Pick<Study, 'id'>>, selected: string | null) {
  const direct = study.id === 'elbow-flexion' && study.bodyAreas?.includes('elbow')
    ? directConditionFor(selected) : undefined;
  // Shared regional coverage is not evidence of a diagnosis or causal association.
  return conditions.filter(topic => topic === direct || study.bodyAreas?.includes(topic.area) ||
    (study.bodyAreas?.includes('forearm') && topic.area === 'elbow'))
    .sort((a,b) => Number(includesStructure(b, selected)) - Number(includesStructure(a, selected)));
}

export function ExerciseTopics({ study, selected, pause, onReturn }: {
  study: Study; selected?: { id: string; name: string }; pause: () => void; onReturn?: () => void;
}) {
  const [topic, setTopic] = useState<Condition | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const related = relatedTopics(study, selected?.id ?? null);
  const shoulderAttachment = related.some(item => item.id === 'slap' && !study.bodyAreas?.includes(item.area));
  useEffect(() => {
    if (!topic || !dialog.current) return;
    const modal = dialog.current;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    modal.querySelector<HTMLButtonElement>('.guide-heading button')?.focus({ preventScroll: true });
  }, [topic]);
  if (!related.length) return null;
  return <section className="topic-entry" aria-label="부상과 증상">
    <h2>부상과 증상</h2>
    <p>{shoulderAttachment ? '위팔두갈래근 긴갈래가 어깨에 붙는 곳과 팔꿈치 주변의 사례입니다.' : '같은 부위의 사례입니다.'}
      {' '}이 운동이 부상을 일으킨다는 뜻은 아닙니다.</p>
    <div className="topic-list">{related.map(item =>
      <button key={item.id} aria-haspopup="dialog" onClick={() => { pause(); setTopic(item); }}>
        <span>{item.title}
          {selected && includesStructure(item,selected.id) && <small>{selected.name} 함께 보기</small>}
        </span><ArrowUpRight size={17} aria-hidden/>
      </button>)}</div>
    <dialog ref={dialog} className="atlas topic-modal" aria-label="부상과 증상 비교"
      onClose={event => { if (!event.currentTarget.open) setTopic(null); }}>
      {topic && <>
        <ConditionGuide key={topic.id} topic={topic} related={related} choose={setTopic}
          close={() => { dialog.current?.close(); onReturn?.(); }} />
        <footer><a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html" target="_blank" rel="noreferrer">BodyParts3D</a>
          {' '}© The Database Center for Life Science · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
          <p>4.0 축소 모델의 일부를 변환하고 설명용 조직이나 형태 변화를 추가했습니다. 표면 간격과 부착 경계를 측정할 수 없습니다.</p>
          <LicenseLink />
        </footer>
      </>}
    </dialog>
  </section>;
}
