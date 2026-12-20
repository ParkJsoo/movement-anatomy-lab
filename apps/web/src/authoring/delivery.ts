import { armIds } from '../anatomy/fullBody/armProfiles';
import { depths, limits, type summary } from './audit';
import { mm } from './balance';
import type { optimizeMovement } from './sweep';
import { validationDepths, type validateVolume } from './resolve';
import { exercises } from './rig';

type Report=ReturnType<typeof optimizeMovement>;
type Validation=ReturnType<typeof validateVolume>;
export const reasons={
  new:'새 경고', bone:'뼈와 교차', outside:'공통 21개 부위 밖의 근육', unsampled:'관통 측정점 없음',
  residual:'보정 후 교차 잔존', excluded:'관통 보정에서 제외', remaining:'기존 교차 잔존',
  gap:'표지 간격 초과', stretch:'과도한 늘어남', collapse:'삼각형 면적 감소', fold:'자기 교차', volume:'부피 오차',
} as const;

export function queueFor(report:Report) {
  const shared=new Set(report.traces.filter(t=>t.kind==='volume').map(t=>t.id));
  const labels=(id:string)=>{
    const {label,side}=report.structures[id];
    return (side==='left'?'왼쪽 ':side==='right'?'오른쪽 ':'')+label;
  };
  return report.traces.flatMap(t=>{
    const {id,other,kind}=t;
    const flags=t.after.flatMap((r,i)=>r.value>=limits[kind]?[i]:[]);
    if (!flags.length) return [];
    const added=flags.filter(i=>t.before[i].value<limits[kind]);
    const peak=(added.length?added:flags).reduce((best,i)=>{
      const a=t.after[best],b=t.after[i];
      return (mm(b)>mm(a) || (mm(b)===mm(a) && b.value>a.value))?i:best;
    });
    const sample=t.after[peak];
    const pair=(p:{id:string;other:string})=>p.id===id && p.other===other;
    const relief=report.residual.find(pair);
    const selected=report.sweeps.some(s=>s.extra.length && pair(s))||report.shapes.some(g=>g.pairs.some(pair))||!!relief?.extra.length||report.groups.some(g=>pair(g)||g.contacts.some(c=>
      (id===g.extra[0].id&&other===c.id)||(other===g.extra[0].id&&id===c.id))) ||
      report.steps.some(pair)||report.pairs.some(pair);
    const excluded=report.rejected.find(pair);
    const reason=added.length?'new':kind!=='muscle'?kind:!shared.has(other!) && !relief?.extra.length?'outside':
      !sample.pen?'unsampled':selected?'residual':excluded?'excluded':'remaining';
    return [{id,other,kind,label:labels(id)+(other?' / '+labels(other):''),reason,
      explanation:reasons[reason],poses:flags.length,index:peak,depth:depths[peak],sample,
      newPoses:added.length,excluded:selected?undefined:excluded?.reason,intervalStop:report.stops.find(pair)?.reason,
      groupStop:report.skipped.find(pair)?.reason,residualStop:relief?.reason}];
  }).sort((a,b)=>b.newPoses-a.newPoses || mm(b.sample)-mm(a.sample) || b.poses-a.poses);
}

export function delivery(report:Report,models:Record<string,string>,stats:ReturnType<typeof summary>,validation:Validation) {
  const {exercise,radii,patches,unavailable}=report;
  const issues=queueFor(report);
  const missing=unavailable.map(id=>({id,...report.structures[id]}));
  const groups=report.groups.map(({id,other,history})=>({id,other,...history}));
  const pending=groups.reduce((n,g)=>n+g.pending.length,0);
  const names=armIds.flatMap(id=>[id,id+'M']);
  const complete=validation.samples.length===validationDepths.length &&
    validation.samples.every((s,i)=>s.depth===validationDepths[i] && names.every(name=>{
      const x=s.errors[name];
      return Number.isFinite(x) && x>=0 && x<=validation.peak;
    }));
  const blocked=[
    ...(!complete?['incomplete']:[]),
    ...(!(validation.peak>=0 && validation.peak<limits.volume)?['volume']:[]),
    ...(stats.newFlags.length||issues.some(s=>s.newPoses)?['new']:[]),
    ...(pending?['pose']:[]),
  ];
  const passed=!blocked.length;
  const queue={exercise,label:exercises[exercise].label,passed,blocked,issues,missing,groups,stops:report.stops,
    maxima:report.maxima,sweeps:report.sweeps,shapes:report.shapes,skippedShapes:report.skippedShapes,skipped:report.skipped,residual:report.residual,validationPeak:validation.peak,newFlags:stats.newFlags};
  const candidate=passed?{
    format:patches.some(p=>p.sweep)?'arm-fit-v3':patches.some(p=>p.radiusMm!==undefined)?'arm-fit-v2':'arm-fit-v1',exercise,models,reviewRequired:true,
    order:['start','end','middle'],offsetUnit:'mm',radii,patches,
    validationPeak:validation.peak,reviewFile:exercise+'.review.json',
  }:undefined;
  return {queue,candidate};
}
