// A qualitative balance about one joint. Load is the combined external
// turning effect, not a force vector inferred from the mesh or the camera.
export type Action = 'flex' | 'extend';
export type Phase = Action | 'hold';
export type Load = 'balanced' | 'flex' | 'flexMore' | 'extend' | 'extendMore';
export type Condition = Readonly<{load:Load; phase:Phase}>;
export type Pair = readonly [Condition,Condition];
export type Example = 'motion' | 'direction' | 'size';

export const phases:Record<Phase,string>={flex:'굽히는 중',hold:'자세 유지',extend:'펴는 중'};
export const loads:Record<Load,string>={
  extend:'펴는 쪽',extendMore:'펴는 쪽 · 강',flex:'굽히는 쪽',flexMore:'굽히는 쪽 · 강',balanced:'서로 상쇄',
};
export const actions:Record<Action,string>={flex:'굽힘근',extend:'폄근'};
const opposite:Record<Action,Action>={flex:'extend',extend:'flex'};
const stronger:Record<Action,Load>={flex:'flexMore',extend:'extendMore'};

export function examplePair(example:Example, action:Action|null|undefined):Pair {
  const drive=action ?? 'flex';
  const load=opposite[drive];
  switch (example) {
    case 'motion': return [{load,phase:drive},{load,phase:load}];
    case 'direction': return [{load,phase:'hold'},{load:drive,phase:'hold'}];
    case 'size': return [{load,phase:'hold'},{load:stronger[load],phase:'hold'}];
  }
}

function external(load:Load):Action|null {
  if (load==='balanced') return null;
  return load==='flex' || load==='flexMore' ? 'flex' : 'extend';
}

// Static or slow, steady movement, other joints fixed, passive moments
// neglected. No inference about a specific muscle's activation or fibers.
export function loadRole({load,phase}:Condition, selected:Action|null|undefined) {
  const outside=external(load);
  const required=outside && opposite[outside];
  const relation=selected===undefined ? 'unselected' : selected===null ? 'bone' : !required ? 'unknown' :
    selected===required ? 'supports' : 'opposes';
  const task=!required ? 'unknown' : phase==='hold' ? 'isometric' :
    phase===required ? 'concentric' : 'eccentric';
  return {required,relation,task} as const;
}

export function difference([a,b]:Pair) {
  const left=external(a.load), right=external(b.load);
  if (a.load===b.load && a.phase===b.phase) return '두 조건이 같아요. 외부 부하나 운동 상태를 바꿔 보세요.';
  if (!left || !right)
    return '외부 부하가 상쇄되면 어느 근육이 얼마나 힘을 내는지 알 수 없어요. 양쪽 근육이 함께 힘을 낼 수도 있어요.';
  if (left!==right)
    return '외부 부하가 반대로 걸리면 이에 맞서는 근육군도 바뀌어요.';
  const group=actions[opposite[left]];
  const size=a.load===b.load ? '' : '더 강한 부하에는 더 큰 반대 모멘트가 필요해요. ';
  if (a.phase===b.phase) return size+'같은 '+group+' 쪽이 각도를 조절하지만 개별 근육이 힘을 나누는 비율은 알 수 없어요.';
  return size+'같은 '+group+'도 움직임에 따라 역할이 달라져요.';
}
