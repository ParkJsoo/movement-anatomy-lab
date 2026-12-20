import type { Mesh } from 'three';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { depths, measure, type Reading, type Trace } from './audit';
import { mm, pairMoves, regression } from './balance';
import type { coordinate } from './group';
import { bindPatch, fits, influence, type Patch } from './patch';
import { penetration } from './penetration';
import { failure } from './polish';
import { rig, sides } from './rig';
import { evaluate, fineGrid, improves, intervals, neighbourGrid } from './sequence';
import { crossings, surface } from './surface';

type Report=ReturnType<typeof coordinate>;
type Curve=Report['curves'][number];
const peak=(rows:Reading[])=>Math.max(...rows.map(mm));
const pair=(t:Trace)=>(c:Curve)=>t.id===c.id && t.other===c.other;

// External neighbours need the full movement, not only the arm profile.
function fullCurve(r:Report,atlas:Mesh[],t:Trace,patches:Patch[]) {
  const model=rig(r.exercise,atlas,r.radii,patches);
  const [a,b]=[t.id,t.other].map(id=>surface(model.meshes.find(m=>m.name===id)!));
  const values=fineGrid.map(d=>{
    model.apply(phaseAt(d,0));
    a.update();
    b.update();
    const hit=crossings(a,b);
    return hit.value?{...hit,pen:penetration(a,b)}:hit;
  });
  model.dispose();
  return values;
}

export function bisect(a:number[],b:number[]) {
  const v=a.map((x,i)=>x+b[i]);
  const n=Math.hypot(...v);
  return n>1e-6?v.map(x=>x/n):undefined;
}

// Short disjoint peaks must improve together. A single extended peak
// can instead use a plateau. Retain the same two-millimetre budget.
function proposals(r:Report,atlas:Mesh[],t:Trace,fine:Reading[]) {
  const model=rig(r.exercise,atlas,r.radii,r.patches);
  const [a,b]=[t.id,t.other].map(id=>surface(model.meshes.find(m=>m.name===id)!));
  const budget=new Map(model.parts.map(m=>[m.name,1]));
  const windows=intervals(t.after,.32).filter(w=>mm(t.after[w.seeds[0]])>=peak(t.after)-.05);
  const ranked=windows.map(({start,end,seeds})=>{
    const i=seeds[0],d=depths[i],pen=t.after[i].pen!;
    const moves=(p:typeof pen,at:number)=>pairMoves(model,t.id,t.other!,p,at,budget);
    model.apply(phaseAt(d,0));
    const candidates=moves(pen,d).flatMap(move=>{
      const target=move.id===t.id?a:b;
      const vertices=move.vertex===undefined?[0,1,2].map(j=>target.mesh.geometry.index!.getX(3*pen.face+j)):[move.vertex];
      return vertices.map(vertex=>({...move,vertex,start:windows.length>1?d:start,end:windows.length>1?d:end}));
    });
    // Near a change of closest triangle, moving towards just one exit
    // can increase depth on its opposite side. Compare in one arm frame.
    const nearby=fineGrid.flatMap((x,j)=>x>=start && x<=end?[j]:[]);
    if (nearby.length) {
      const k=nearby.reduce((u,v)=>mm(fine[u])>=mm(fine[v])?u:v);
      const other=fine[k].pen;
      if (other && other.reverse===pen.reverse && other.vertex===pen.vertex && other.face!==pen.face) {
        model.apply(phaseAt(fineGrid[k],0));
        const first=moves(pen,fineGrid[k]).find(m=>m.vertex!==undefined);
        const second=moves(other,fineGrid[k]).find(m=>m.vertex!==undefined);
        if (first && second) {
          const direction=bisect(first.direction,second.direction);
          if (direction) candidates.push({...second,vertex:pen.vertex,direction});
        }
      }
    }
    const options=candidates.flatMap(p=>[1,.75,.5,.25,.125].map(scale=>({
      ...p,crest:true,compact:true,offsetMm:p.offsetMm*scale,
    }))).filter(p=>fits(p,r.patches)).map(patch=>{
      const target=patch.id===t.id?a:b;
      const rest=atlas.find(m=>m.name===patch.id)!.geometry;
      return {patch,target,move:bindPatch(target.mesh,patch,rest),next:t.after.slice()};
    });
    evaluate(model,a,b,options);
    const local=(rows:Reading[])=>peak(rows.filter((_,j)=>depths[j]>=start && depths[j]<=end));
    return options.filter(o=>local(o.next)<=peak(t.after)-.05 && !regression(t,o.next) &&
      o.next.every((x,j)=>x.value<=t.after[j].value))
      .sort((x,y)=>local(x.next)-local(y.next)||x.patch.offsetMm-y.patch.offsetMm).map(o=>o.patch);
  });
  model.dispose();
  return ranked;
}

type Scan=ReturnType<typeof measure>['checks'];
export function unsafe(base:Scan,next:Scan,indices:number[][]) {
  for (const [j,c] of base.entries()) {
    const n=next[j];
    if (!n || n.id!==c.id || n.other!==c.other || n.kind!==c.kind || n.values.length!==c.values.length)
      throw Error('Inconsistent residual check');
    if (['bone','muscle','fold'].includes(c.kind) && n.values.some((v,i)=>v.value>c.values[i].value))
      return 'faces';
  }
  return failure(base,next,indices)?.reason;
}

function attempt(r:Report,atlas:Mesh[],t:Report['traces'][number],prior:Reading[],extra:Patch[]) {
  const patches=r.patches.slice();
  for (const p of extra) {
    if (!fits(p,patches)) return {reason:'budget'};
    patches.push(p);
  }
  const ids=new Set(extra.map(p=>p.id));
  const grids=[depths,fineGrid,neighbourGrid];
  const grid=[...new Set(grids.flat())].filter(d=>extra.some(p=>influence(p,d)));
  const indices=grids.map(g=>grid.flatMap((d,i)=>g.includes(d)?[i]:[]));
  const scan=(ps:Patch[])=>measure(r.exercise,atlas,r.radii,ps,{grid,ids}).checks;
  const base=scan(r.patches),next=scan(patches);
  const reason=unsafe(base,next,indices);
  if (reason) return {reason};
  // Outside the union of the tapers, existing readings are unchanged.
  const update=(id:string,other:string|undefined,kind:Trace['kind'],samples:Reading[],times:number[])=>{
    const row=next.find(c=>c.id===id && c.other===other && c.kind===kind);
    if (!row) return samples;
    return times.map((d,i)=>row.values[grid.indexOf(d)]??samples[i]);
  };
  const traces=r.traces.map(s=>({...s,after:update(s.id,s.other,s.kind,s.after,depths)}));
  const after=update(t.id,t.other,'muscle',prior,fineGrid);
  if (!improves(t,traces[r.traces.indexOf(t)].after) || !improves({...t,after:prior},after)) return {reason:'peak'};
  if (traces.some(s=>regression({...s,after:s.balanced},s.after))) return {reason:'audit'};
  const curves=r.curves.map(c=>({...c,after:update(c.id,c.other,'muscle',c.after,fineGrid)}));
  if (!curves.some(pair(t))) {
    const balanced=fullCurve(r,atlas,t,r.balancedPatches);
    curves.push({id:t.id,other:t.other!,balanced,after});
  }
  if (curves.some(c=>regression({...t,after:c.balanced},c.after))) return {reason:'audit'};
  return {updated:{...r,patches,traces,curves},after};
}

export function relieve(report:Report,atlas:Mesh[]) {
  const residual:{id:string;other:string;beforeMm:number;afterMm:number;extra:Patch[];attempts:number;reason?:string}[]=[];
  let current=report;
  for (const side of sides) {
    const t=current.traces.filter(s=>s.kind==='muscle' && report.structures[s.id].side===side && peak(s.after)>=1)
      .sort((a,b)=>peak(b.after)-peak(a.after))[0];
    if (!t) continue;
    const prior=current.curves.find(pair(t))?.after??fullCurve(current,atlas,t,current.patches);
    const choices=proposals(current,atlas,t,prior);
    const stat={id:t.id,other:t.other!,beforeMm:peak(prior)};
    let reason='no-candidate',attempts=0;
    for (let i=0;i<4 && choices.length && choices.every(opts=>opts.length);i++) {
      if (choices.every(opts=>i>=opts.length)) break;
      const extra=choices.map(opts=>opts[Math.min(i,opts.length-1)]);
      attempts++;
      const result=attempt(current,atlas,t,prior,extra);
      if (result.updated) {
        current=result.updated;
        residual.push({...stat,afterMm:peak(result.after),extra,attempts});
        reason='';
        break;
      }
      reason=result.reason;
    }
    if (reason) residual.push({...stat,afterMm:stat.beforeMm,extra:[],attempts,reason});
  }
  return {...current,residual};
}
