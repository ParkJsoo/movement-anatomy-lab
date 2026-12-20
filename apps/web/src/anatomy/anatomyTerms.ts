import { BODY_GROUPS, type BodyAreaId } from './bodyAreas';

export const compact = (text:string) => text.normalize('NFKC').toLowerCase().replace(/[\s·()_–-]/g,'');

export const areaNames = BODY_GROUPS.flatMap(group => group.areas.map(area => ({
  ...area, group:group.label, groupId:group.id,
})));

const areaAliases:Partial<Record<BodyAreaId,string[]>> = {
  hip:['엉덩이','엉덩관절','둔부'], thigh:['넓적다리','넙다리'],
  calf:['장딴지'], abdomen:['배'], 'upper-arm':['상완'], forearm:['전완'],
};
const regionGroups = new Map<string,readonly (typeof BODY_GROUPS)[number]['id'][]>([
  ['몸통',['trunk']], ['하지',['lower-limb']],
  ['하체',['lower-limb']], ['다리',['lower-limb']], ['상체',['upper-limb','trunk']], ['팔',['upper-limb']],
]);

// A topic can lead to an area without being a synonym for a particular muscle.
export function searchAreas(term:string) {
  const direct = areaNames.filter(a=>[a.id,a.label,...a.label.split('·'),...(areaAliases[a.id] ?? [])]
    .some(name=>compact(name)===term));
  if (direct.length) return direct;
  if (term==='코어' || term==='core') return areaNames.filter(a=>a.id==='abdomen');
  return areaNames.filter(a=>regionGroups.get(term)?.includes(a.groupId) ||
    compact(a.group)===term);
}

const sidePrefix = /^(왼쪽?|오른쪽?|좌측|우측|left|right)/;

export function searchIntent(query:string) {
  const raw = query.normalize('NFKC').trim();
  const exerciseOnly = raw.endsWith('운동') && compact(raw.slice(0,-2)).length>0;
  const text = exerciseOnly ? raw.slice(0,-2).trim() : raw;
  const term = compact(text);
  const prefix = term.match(sidePrefix)?.[0];
  const side = prefix && (/^(왼|좌|left)/.test(prefix) ? 'left' : 'right');
  const base = term.replace(sidePrefix,'');
  const topic = base==='core' ? '코어' : base;
  return {text,term,base,side,exerciseOnly,regions:searchAreas(base),
    topic:topic==='상체' || topic==='하체' || topic==='코어' ? topic : undefined};
}

export const quadriceps = ['넙다리곧은근','가쪽넓은근','안쪽넓은근','중간넓은근'];
export const hamstrings = ['넙다리두갈래근','반힘줄근','반막근'];

// Membership covers available surfaces only. A group query may expose just
// one member in a motion, in which case the link must name that member.
export const muscleGroups = [
  {label:'대퇴사두근', names:['넙다리네갈래근','quadriceps','quads'], roots:quadriceps},
  {label:'햄스트링', names:['햄스트링근','hamstrings'], roots:hamstrings},
  {label:'복근', names:['복부근육','abs','abdominals'], roots:['배바깥빗근']},
  {label:'둔근', names:['볼기근','엉덩이근육','glutes'], roots:['큰볼기근','중간볼기근','작은볼기근']},
  {label:'척추기립근', names:['척주세움근','척주기립근','기립근','erector spinae'], roots:['가장긴근','엉덩갈비근']},
  {label:'가슴근육', names:['가슴근'], roots:['큰가슴근','작은가슴근']},
  {label:'회전근개', names:['돌림근띠','rotator cuff'], roots:['가시위근','가시아래근','작은원근','어깨밑근']},
];

export const muscleAliases = new Map([
  ['위팔두갈래근',['이두','이두근']], ['위팔세갈래근',['삼두','삼두근']],
  ['넓은등근',['lats']],
]);

// Do not fall back to an unrelated substring when a model or a filtered
// index lacks the named group. Keep qualifiers such as 왼쪽 or 장두 intact.
const registered = new Set([
  ...muscleGroups.flatMap(group=>[group.label,...group.names]),
  ...Array.from(muscleAliases.values()).flat(),
].map(compact));
export const isMuscleTerm = (term:string)=>registered.has(term.replace(sidePrefix,''));

export const unmodeled = [{
  names:['복직근','배곧은근','rectus abdominis'],
  area:areaNames.find(area=>area.id==='abdomen')!,
  notice:'전신 모델에는 배곧은근(복직근)이 없어요.',
}];
