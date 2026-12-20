import { Vector3, type Mesh } from 'three';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { depths, limits, measure, type Reading, type Trace } from './audit';
import type { Refined } from './resolve';
import type { Patch } from './patch';
import { rig } from './rig';
import { surface } from './surface';
import { penetration, type Penetration } from './penetration';

export const mm=(r:Reading)=>r.pen?.mm??0;
const sum=(rs:Reading[],read:(r:Reading)=>number)=>rs.reduce((total,r)=>total+read(r),0);
const count=(r:Reading)=>r.value;

export function sampleDepths(report:Refined,atlas:Mesh[]) {
  const model=rig(report.exercise,atlas,report.radii,report.patches);
  const surfaces=new Map(model.meshes.map(m=>[m.name,surface(m)]));
  const pairs=report.traces.filter(t=>t.kind==='bone'||t.kind==='muscle');
  for (const [i,d] of depths.entries()) {
    model.apply(phaseAt(d,0));
    for (const s of surfaces.values()) s.update();
    for (const t of pairs) {
      const r=t.after[i];
      if (r.value) r.pen=penetration(surfaces.get(t.id)!,surfaces.get(t.other!)!);
    }
  }
  model.dispose();
}

// Move the penetrating vertex toward its nearest exit and the opposing
// patch in the opposite direction. Never spend the same offset twice.
export function pairMoves(model:ReturnType<typeof rig>,id:string,other:string,pen:Penetration,
  depth:number,budget:Map<string,number>) {
  const [inner,outer]=pen.reverse?[other,id]:[id,other];
  const side=model.parts.find(m=>m.name===id)!.userData.side;
  const upper=model.meshes.find(m=>m.userData.label==='위팔뼈' && m.userData.side===side)!;
  const axis=new Vector3().fromArray(pen.nearestMm).sub(new Vector3().fromArray(pen.insideMm))
    .transformDirection(upper.matrix.clone().invert());
  const patches:Patch[]=[];
  for (const name of [inner,outer]) {
    const offsetMm=Math.min(budget.get(name)??0,1,pen.mm*.4);
    if (offsetMm<=0) continue;
    const inside=name===inner;
    const mesh=model.parts.find(m=>m.name===name)!;
    const face=inside?Math.floor(mesh.geometry.index!.array.indexOf(pen.vertex)/3):pen.face;
    patches.push({id:name,other:inside?outer:inner,face,narrow:true,vertex:inside?pen.vertex:undefined,
      direction:axis.clone().multiplyScalar(inside?1:-1).toArray(),offsetMm,start:depth,end:depth});
  }
  return patches;
}

type Pair={id:string;other:string;index:number;patches:Patch[]};
function seeds(report:Refined,atlas:Mesh[]) {
  const model=rig(report.exercise,atlas,report.radii,report.patches);
  const budget=new Map(model.parts.map(m=>[m.name,2]));
  for (const p of report.patches) budget.set(p.id,budget.get(p.id)!-p.offsetMm);
  const ranked=report.traces.filter(t=>t.kind==='muscle' && budget.has(t.other!)).map(t=>{
    const index=t.after.reduce((best,r,i)=>mm(r)>mm(t.after[best])?i:best,0);
    const gain=sum(t.after,count)-sum(t.before,count);
    return {t,index,peak:mm(t.after[index]),gain};
  }).sort((a,b)=>Number(b.gain>0)-Number(a.gain>0)||b.peak-a.peak);
  const used=new Set<string>(),pairs:Pair[]=[];
  for (const {t,index,peak} of ranked) {
    const id=t.id, other=t.other!;
    if (peak<1 || used.has(id) || used.has(other)) continue;
    const pen=t.after[index].pen!;
    const depth=depths[index];
    model.apply(phaseAt(depth,0));
    const patches=pairMoves(model,id,other,pen,depth,budget);
    if (!patches.length) continue;
    pairs.push({id,other,index,patches});
    used.add(id);
    used.add(other);
  }
  model.dispose();
  return pairs;
}

export function regression(t:Trace,next:Reading[]) {
  if (next.some((r,i)=>r.value>=limits[t.kind] && t.after[i].value<limits[t.kind])) return 'flag';
  if (t.kind==='fold' && sum(next,count)>sum(t.after,count)) return 'fold';
  if (t.kind==='muscle'||t.kind==='bone') {
    if (next.some((r,i)=>r.value && !r.pen && t.after[i].pen)) return 'unsampled';
    if (next.some((r,i)=>mm(r)>mm(t.after[i])+.05)) return 'deeper';
    if (sum(next,mm)>sum(t.after,mm)+.001) return 'sum';
    if (sum(next,count)>sum(t.after,count)) return 'faces';
  }
}

// Try disjoint pairs together. Reject both contributors to a failed
// interaction, then re-evaluate the survivors against all their neighbours.
export function balance(report:Refined,atlas:Mesh[]) {
  let pairs=seeds(report,atlas);
  let attempt=0;
  const rejected:{id:string;other:string;reason:string}[]=[];
  for (;;) {
    const extra=pairs.flatMap(p=>p.patches);
    const patches=[...report.patches,...extra];
    const {checks}=measure(report.exercise,atlas,report.radii,patches,{base:report.traces,extra});
    const traces=report.traces.map((t,j)=>({...t,local:t.after,after:checks[j].values}));
    const failed=new Map<string,string>();
    for (const [j,t] of report.traces.entries()) {
      const reason=regression(t,traces[j].after);
      if (!reason) continue;
      failed.set(t.id,reason);
      if (t.other) failed.set(t.other,reason);
    }
    const remaining:Pair[]=[];
    for (const pair of pairs) {
      const {id,other,index}=pair;
      const t=traces.find(t=>t.id===id && t.other===other && t.kind==='muscle')!;
      const reason=failed.get(id) || failed.get(other) ||
        (mm(t.after[index])>mm(t.local[index])-.05 || sum(t.after,mm)>=sum(t.local,mm)?'target':null);
      if (!reason) remaining.push(pair);
      else if (!attempt) remaining.push({...pair,patches:pair.patches.map(p=>({...p,offsetMm:p.offsetMm*.25}))});
      else rejected.push({id,other,reason});
    }
    if (remaining.every((p,i)=>p===pairs[i]) && remaining.length===pairs.length)
      return {...report,traces,localPatches:report.patches,patches,pairs,rejected};
    pairs=remaining;
    attempt++;
  }
}
export type Balanced=ReturnType<typeof balance>;
