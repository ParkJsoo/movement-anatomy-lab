import { latNames } from './fullBody/latNames';
import { motionUrl, structureLinks } from './motionStructures';
import { quadriceps, hamstrings } from './atlasSearch';
import { BenchPressIcon } from './fullBody/BenchPressIcon';
import { DeadliftIcon } from './fullBody/DeadliftIcon';
import { HangingKneeRaiseIcon, HangingLegRaiseIcon } from './fullBody/HangingRaiseIcon';
import { PullUpIcon, ScapularPullUpIcon } from './fullBody/PullUpIcon';
import { SquatIcon } from './fullBody/SquatIcon';
import type { MotionEntry } from './fullBody/types';
import { aliases, exerciseList } from './exerciseGroups';
import type { Study } from './motion';

export { motionUrl } from './motionStructures';

const pulling = ['넓은등근','어깨뼈','위팔뼈','큰원근','등세모근','큰마름근','작은마름근','앞톱니근','빗장뼈'];
const raising = ['큰허리근','엉덩근','넙다리곧은근','볼기뼈','넙다리뼈','배바깥빗근'];
const latView = {
  id:'lats', label:'광배근과 뼈 보기', area:'upper-back',
  terms:['광배근','넓은등근','latissimus dorsi','latissimus','lats'],
  muscles:latNames.map(item=>item.id),
} as const;

// One entry per bundled exercise. An optional catalog study with the same
// ID supplies comparison clips, never a second exercise in the search menu.
export const motions:readonly MotionEntry[] = __DEMO__ ? [] : [
  { id:'squat', structures:['큰볼기근','넙다리곧은근','넙다리뼈','무릎뼈','정강뼈','볼기뼈',...quadriceps.slice(1),...hamstrings,'가자미근','장딴지근'],
    label:'스쿼트', areas:['hip','thigh','knee','ankle-foot'] as const, terms:['스쾃','스퀏','스쿼팅','squat','squats'],
    Icon:SquatIcon, load:()=>import('./fullBody/squat') },
  { id:'deadlift', structures:['큰볼기근',...hamstrings,'넙다리뼈','볼기뼈','정강뼈','무릎뼈',...quadriceps,'가장긴근'],
    label:'데드리프트', areas:['hip','thigh','knee','lower-back'] as const,
    terms:['데드','컨벤셔널 데드리프트','바벨 데드리프트','컨벤셔널 바벨 데드리프트','양손 바벨 데드리프트',
      'deadlifts','conventional deadlift','barbell deadlift','conventional barbell deadlift','two-handed barbell deadlift'],
    Icon:DeadliftIcon, load:()=>import('./fullBody/deadlift') },
  { id:'bench-press', structures:['큰가슴근','위팔뼈','어깨세모근','위팔세갈래근','어깨뼈','빗장뼈','노뼈','자뼈'],
    label:'벤치프레스', areas:['chest','shoulder','upper-arm','elbow'] as const,
    terms:['벤치','벤프','플랫 벤치프레스','바벨 벤치프레스','플랫 바벨 벤치프레스','바벨 플랫 벤치프레스',
      'bench','flat bench press','barbell bench press','flat barbell bench press','barbell flat bench press'],
    Icon:BenchPressIcon, load:()=>import('./fullBody/benchPress') },
  { id:'pull-up', structures:[...pulling,'위팔두갈래근','위팔근','노뼈','자뼈'],
    label:'풀업', areas:['upper-back','shoulder','upper-arm','elbow','forearm'] as const,
    terms:['턱걸이','오버핸드 풀업','오버그립 풀업','철봉 턱걸이','pull-ups','overhand pull-up','pronated pull-up'],
    additionalStructures:latNames, boneView:latView, Icon:PullUpIcon, load:()=>import('./fullBody/pullUp') },
  { id:'scapular-pull-up', structures:[...pulling],
    label:'견갑 풀업', areas:['upper-back','shoulder'] as const,
    terms:['견갑 턱걸이','견갑골 풀업','스캐풀라 풀업','스캐퓰라 풀업','스카풀라 풀업','scapular pull-ups','scapula pull-up','scap pull-up'],
    additionalStructures:latNames, boneView:latView, Icon:ScapularPullUpIcon, load:()=>import('./fullBody/scapularPullUp') },
  { id:'hanging-knee-raise', structures:[...raising,'무릎뼈','정강뼈'],
    label:'행잉 니 레이즈', areas:['hip','thigh','knee','abdomen'] as const,
    terms:['매달려 무릎 올리기','매달려 무릎 들기','철봉 무릎 올리기','행잉 니업','hanging knee raises','hanging knee tuck'],
    Icon:HangingKneeRaiseIcon, load:()=>import('./fullBody/hangingKneeRaise') },
  { id:'hanging-leg-raise', structures:[...raising,...hamstrings],
    label:'행잉 레그 레이즈', areas:['hip','thigh','abdomen'] as const,
    terms:['매달려 다리 올리기','매달려 다리 들기','철봉 다리 올리기','행잉 레그 리프트','hanging leg raises','hanging straight leg raise'],
    Icon:HangingLegRaiseIcon, load:()=>import('./fullBody/hangingLegRaise') },
];

const key = (text:string) => text.normalize('NFKC').toLowerCase().replace(/[\s·-]/g,'');
export const motionTerms = (motion:MotionEntry) =>
  [motion.id,motion.label,...motion.terms].flatMap(name=>[name,'전신 '+name]);
export const studyUrl = (id:string) => '/anatomy/studies?study='+encodeURIComponent(id);

export const searchStructures = (query:string)=>structureLinks(motions,query);

export function searchExercises(query:string, studies:Study[] = []) {
  const views = searchStructures(query);
  const term = key(query);
  const results = [];
  for (const {id,label,full,study} of exerciseList(studies,motions)) {
    const view = views.find(row=>row.id===id);
    if (view) {
      results.push(view);
      continue;
    }
    const names = full ? motionTerms(full) : [label];
    if (study) names.push(study.label);
    const exact = names.some(name=>key(name)===term);
    if ([...names,id,aliases.get(id) ?? ''].some(name=>key(name).includes(term))) {
      results.push({label,href:full ? motionUrl(id) : studyUrl(id),exact,detail:full ? '전신 3D' : study?.region});
    }
  }
  return results.sort((a,b)=>('rank' in a ? a.rank : Number.MAX_SAFE_INTEGER)-('rank' in b ? b.rank : Number.MAX_SAFE_INTEGER));
}
