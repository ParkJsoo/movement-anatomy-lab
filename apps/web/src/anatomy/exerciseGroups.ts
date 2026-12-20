import { compact, searchAreas } from './anatomyTerms';
import type { BodyAreaId } from './bodyAreas';
import type { Study } from './motion';
import type { MotionEntry } from './fullBody/types';

export const aliases = new Map([
  ['heel-raise', '카프레이즈 카프레이스 calf raise'], ['elbow-flexion', '암컬 바이셉스컬 이두컬 biceps curl'],
  ['knee-curl', '레그컬 leg curl'],
  ['seated-knee-extension', '레그익스텐션 leg extension'], ['side-hip-abduction', '힙어브덕션 hip abduction'],
  ['shoulder-elevation', '프론트레이즈 사이드레터럴레이즈 lateral raise front raise'],
  ['supine-elbow-extension', '라잉트라이셉스익스텐션 lying triceps extension'],
]);

// A movement has one place on the shelf, but can be opened from every
// associated area. Distal regions take precedence over the forearm or calf.
export const categories = ['골반·다리','어깨·팔','몸통','손목·손','발목·발','머리·목','기타'] as const;
export type Exercise = {
  id:string;
  label:string;
  areas:readonly BodyAreaId[];
  study?:Study;
  full?:MotionEntry;
};

// Legacy catalogs can omit bodyAreas. Resolve whole region names only,
// so 손목 never registers as 목. Explicit IDs always take precedence.
function studyAreas(study:Study) {
  if (study.bodyAreas) return study.bodyAreas;
  return [...new Set(study.region.split('·').flatMap(part=>searchAreas(compact(part)).map(area=>area.id)))];
}

export function exerciseList(studies:Study[], motions:readonly MotionEntry[]):Exercise[] {
  const bundled:Exercise[] = motions.map(motion => {
    const study = studies.find(row=>row.id===motion.id);
    return {id:motion.id,label:motion.label,study,full:motion,
      areas:[...new Set<BodyAreaId>([...motion.areas,...(study ? studyAreas(study) : [])])]};
  });
  return bundled.concat(studies.filter(s=>!motions.some(m=>m.id===s.id)).map(study=>({
    id:study.id,label:study.label,areas:studyAreas(study),study,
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
