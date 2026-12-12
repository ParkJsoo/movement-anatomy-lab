import { useId, useState } from 'react';
import { BODY_GROUPS, STATIC_SURFACES } from './bodyAreas';
import { atlasPath } from './atlas';
import { conditions } from './conditions';
import type { Study } from './motion';

export const studyPath = '/anatomy/studies';

function ExerciseLinks({ studies }: { studies: Study[] }) {
  return <ul className="motion-directory">
    {studies.map(study => <li key={study.id}>
      <a href={`${studyPath}?study=${encodeURIComponent(study.id)}`}>
        <span>{study.region}</span><strong>{study.label}</strong>
        <span>{study.clips.map(clip => clip.label).join(' · ')}</span>
      </a>
    </li>)}
  </ul>;
}

export function StudyDirectory({ studies, startWithExercises = false }: { studies: Study[]; startWithExercises?: boolean }) {
  const [byExercise, setByExercise] = useState(() => studies.length > 0 && (startWithExercises || studies.every(study => !study.bodyAreas)));
  const [groupId, setGroupId] = useState<string>(() => (
    BODY_GROUPS.find(group => group.areas.some(area => studies.some(study => study.bodyAreas?.includes(area.id)))) ??
    BODY_GROUPS.find(group => group.areas.some(area => STATIC_SURFACES[area.id])) ??
    BODY_GROUPS[0]
  ).id);
  const areaPanel = useId();
  const group = BODY_GROUPS.find(group => group.id === groupId) ?? BODY_GROUPS[0];
  const unassigned = studies.filter(study => !study.bodyAreas);
  return <>
    <div className="motion-controls" role="group" aria-label="탐색 방식">
      <button aria-pressed={!byExercise} onClick={() => setByExercise(false)}>부위로 보기</button>
      <button disabled={!studies.length} aria-pressed={byExercise} onClick={() => setByExercise(true)}>운동으로 보기</button>
    </div>
    {byExercise ? <ExerciseLinks studies={studies} /> : <>
      <div className="motion-controls" role="group" aria-label="전신 부위">
        {BODY_GROUPS.map(option => <button key={option.id} aria-pressed={option.id === group.id} aria-controls={areaPanel}
          onClick={() => setGroupId(option.id)}>{option.label}</button>)}
      </div>
      <section id={areaPanel} className="motion-body-group" aria-label={group.label}>
        <h2>{group.label}</h2>
        <ul className="motion-areas">
          {group.areas.map(area => {
            const available = studies.filter(study => study.bodyAreas?.includes(area.id));
            const surface = STATIC_SURFACES[area.id];
            const topics = conditions.filter(topic => topic.area === area.id);
            return <li key={area.id}>
              <h3>{area.label}</h3>
              <a href={atlasPath + '?area=' + area.id}>{area.label} 정적 지도</a>
              {surface && <a href={`/anatomy?area=${area.id}`}>{surface.label}</a>}
              {available.length > 0 && <ul>{available.map(study => <li key={study.id}>
                <a href={`${studyPath}?study=${encodeURIComponent(study.id)}`}>{study.label} 운동 장면</a>
              </li>)}</ul>}
              {!available.length && <p>연결된 운동 장면 없음</p>}
              {topics.length > 0 && <div className="area-topics">
                <strong>부상과 증상</strong>
                {topics.map(topic => <a key={topic.id} href={atlasPath + '?condition=' + topic.id}>{topic.title}</a>)}
              </div>}
            </li>;
          })}
        </ul>
      </section>
      {unassigned.length > 0 && <section className="motion-unassigned" aria-label="분류되지 않은 운동">
        <h2>분류되지 않은 운동</h2><ExerciseLinks studies={unassigned} />
      </section>}
    </>}
  </>;
}
