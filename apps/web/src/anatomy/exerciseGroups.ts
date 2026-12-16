import type { BodyAreaId } from './bodyAreas';
import type { Study } from './motion';
import { motions } from './motions';

// A movement has one place on the shelf, but can be opened from every
// associated area. Distal regions take precedence over the forearm or calf.
export const categories = ['골반·다리','어깨·팔','몸통','손목·손','발목·발','머리·목','기타'] as const;
export type Exercise = {
  id:string;
  label:string;
  areas:readonly BodyAreaId[];
  study?:Study;
  full:boolean;
};

export function exerciseList(studies:Study[]):Exercise[] {
  const bundled:Exercise[] = motions.map(motion => {
    const study = studies.find(row=>row.id===motion.id);
    return {id:motion.id,label:motion.label,study,full:true,
      areas:[...new Set<BodyAreaId>([...motion.areas,...(study?.bodyAreas ?? [])])]};
  });
  return bundled.concat(studies.filter(s=>!motions.some(m=>m.id===s.id)).map(study=>({
    id:study.id,label:study.label,areas:study.bodyAreas ?? [],study,full:false,
  })));
}

export function category({areas}:Exercise):typeof categories[number] {
  const has = (...ids:BodyAreaId[])=>ids.some(id=>areas.includes(id));
  if (has('hip','thigh','knee')) return '골반·다리';
  if (has('wrist-hand')) return '손목·손';
  if (has('shoulder','upper-arm','elbow','forearm')) return '어깨·팔';
  if (has('calf','ankle-foot')) return '발목·발';
  if (has('chest','upper-back','lower-back','abdomen')) return '몸통';
  if (has('head','neck')) return '머리·목';
  return '기타';
}
