import { BenchPressIcon } from './fullBody/BenchPressIcon';
import { DeadliftIcon } from './fullBody/DeadliftIcon';
import { SquatIcon } from './fullBody/SquatIcon';
import type { MotionEntry } from './fullBody/types';
import { aliases, exerciseList } from './exerciseGroups';
import type { Study } from './motion';

// One entry per bundled exercise. An optional catalog study with the same
// ID supplies comparison clips, never a second exercise in the search menu.
export const motions:readonly MotionEntry[] = __DEMO__ ? [] : [
  { id:'squat', label:'스쿼트', areas:['hip','thigh','knee','ankle-foot'] as const, terms:['스쾃','스퀏','스쿼팅','squat','squats'],
    Icon:SquatIcon, load:()=>import('./fullBody/squat') },
  { id:'deadlift', label:'데드리프트', areas:['hip','thigh','knee','lower-back'] as const,
    terms:['데드','컨벤셔널 데드리프트','바벨 데드리프트','컨벤셔널 바벨 데드리프트','양손 바벨 데드리프트',
      'deadlifts','conventional deadlift','barbell deadlift','conventional barbell deadlift','two-handed barbell deadlift'],
    Icon:DeadliftIcon, load:()=>import('./fullBody/deadlift') },
  { id:'bench-press', label:'벤치프레스', areas:['chest','shoulder','upper-arm','elbow'] as const,
    terms:['벤치','벤프','플랫 벤치프레스','바벨 벤치프레스','플랫 바벨 벤치프레스','바벨 플랫 벤치프레스',
      'bench','flat bench press','barbell bench press','flat barbell bench press','barbell flat bench press'],
    Icon:BenchPressIcon, load:()=>import('./fullBody/benchPress') },
];

const key = (text:string) => text.normalize('NFKC').toLowerCase().replace(/[\s·-]/g,'');
export const motionTerms = (motion:MotionEntry) =>
  [motion.id,motion.label,...motion.terms].flatMap(name=>[name,'전신 '+name]);
export const motionUrl = (id:string,structure?:string) =>
  '/?motion='+encodeURIComponent(id)+(structure ? '&structure='+encodeURIComponent(structure) : '');
export const studyUrl = (id:string) => '/anatomy/studies?study='+encodeURIComponent(id);

export function searchExercises(query:string, studies:Study[] = []) {
  const term = key(query);
  const results = [];
  for (const {id,label,full,study} of exerciseList(studies,motions)) {
    const names = full ? motionTerms(full) : [label];
    if (study) names.push(study.label);
    const exact = names.some(name=>key(name)===term);
    if ([...names,id,aliases.get(id) ?? ''].some(name=>key(name).includes(term))) {
      results.push({label,href:full ? motionUrl(id) : studyUrl(id),exact,detail:full ? '전신 3D' : study?.region});
    }
  }
  return results;
}
