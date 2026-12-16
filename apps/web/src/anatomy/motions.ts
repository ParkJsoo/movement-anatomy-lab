import { lazy } from 'react';
import type { Study } from './motion';

// One entry per bundled exercise. An optional catalog study with the same
// ID supplies comparison clips, never a second exercise in the search menu.
export const motions = __DEMO__ ? [] : [
  { id:'squat', label:'스쿼트', areas:['hip','thigh','knee','ankle-foot'] as const, terms:['스쾃','스퀏','스쿼팅','squat','squats'],
    page:lazy(()=>import('./FullSquat')) },
];

const key = (text:string) => text.normalize('NFKC').toLowerCase().replace(/[\s·-]/g,'');
export const motionTerms = (motion:typeof motions[number]) =>
  [motion.label,...motion.terms].flatMap(name=>[name,'전신 '+name]);
export const motionUrl = (id:string,structure?:string) =>
  '/?motion='+encodeURIComponent(id)+(structure ? '&structure='+encodeURIComponent(structure) : '');
export const studyUrl = (id:string) => '/anatomy/studies?study='+encodeURIComponent(id);

export function searchExercises(query:string, studies:Study[] = []) {
  const term = key(query);
  const results = [];
  for (const motion of motions) {
    const words = motionTerms(motion).map(key);
    if (words.some(word=>word.includes(term))) {
      results.push({label:motion.label,href:motionUrl(motion.id),exact:words.includes(term),detail:'전신'});
    }
  }
  for (const study of studies) {
    if (motions.some(m=>m.id===study.id)) continue;
    if (key(study.label).includes(term) || key(study.id).includes(term)) {
      results.push({label:study.label,href:studyUrl(study.id),exact:key(study.label)===term,detail:study.region});
    }
  }
  return results;
}
