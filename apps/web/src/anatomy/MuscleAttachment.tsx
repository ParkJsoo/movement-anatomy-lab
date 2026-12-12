import { motionMuscleFact, type MuscleSurface } from './muscleFacts';

export function MuscleAttachment({id, motion}: {id?: string | null; motion?: MuscleSurface}) {
  const fact = motionMuscleFact(motion,id);
  if (!fact) return null;
  return <details className="muscle-attachment">
    <summary>기시·정지와 기능</summary>
    <dl>
      <dt>기시</dt><dd>{fact.origin}</dd>
      <dt>정지</dt><dd>{fact.insertion}</dd>
      <dt>기능</dt><dd>{fact.action}</dd>
    </dl>
    <p>일반적인 부착과 기능입니다. 모형에는 일부 부착 부위가 생략될 수 있습니다. 현재 동작의 근활성도는 표시하지 않습니다.</p>
    <a href={fact.url} target="_blank" rel="noreferrer">{fact.source} ↗</a>
  </details>;
}
