import type { Mesh } from 'three';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { depths, measure, type Reading, type Trace } from './audit';
import { mm, pairMoves, regression, type Balanced } from './balance';
import { bindPatch, influence, type Patch } from './patch';
import { penetration } from './penetration';
import { bindTargets, exercises, rig, sides, type Side } from './rig';
import { crossings, surface } from './surface';

const peak=(rs:Reading[])=>Math.max(...rs.map(mm));
const total=(rs:Reading[])=>rs.reduce((s,r)=>s+mm(r),0);

// Cluster high samples by movement progress. The grid is not uniform.
// Nearby peaks share one plateau with smooth shoulders, even when the
// closest exit switches to a different triangle inside that plateau.
export function intervals(readings:Reading[],margin=.65) {
  const threshold=Math.max(1,peak(readings)-margin);
  const groups:number[][]=[];
  for (const [i,r] of readings.entries()) {
    if (mm(r)<threshold) continue;
    const prev=groups.at(-1);
    if (prev && depths[i]-depths[prev.at(-1)!]<=.1) prev.push(i);
    else groups.push([i]);
  }
  return groups.map(indices=>{
    const start=depths[indices[0]],end=depths[indices.at(-1)!];
    const seen=new Set<string>();
    const seeds=indices.sort((a,b)=>mm(readings[b])-mm(readings[a])).filter(i=>{
      const pen=readings[i].pen!;
      const key=pen.reverse+'-'+pen.face;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return {start,end,seeds:seeds.slice(0,3)};
  }).sort((a,b)=>mm(readings[b.seeds[0]])-mm(readings[a.seeds[0]]));
}

function remaining(model:ReturnType<typeof rig>,patches:Patch[]) {
  const budget=new Map(model.parts.map(m=>[m.name,2]));
  for (const p of patches) budget.set(p.id,budget.get(p.id)!-p.offsetMm);
  return budget;
}

// A large face can have no vertex near its centroid. Test its actual
// corners independently, using the exit direction in the humeral frame.
function rank(report:Balanced,atlas:Mesh[],t:Trace) {
  const model=rig(report.exercise,atlas,report.radii,report.patches);
  const budget=remaining(model,report.patches);
  const [a,b]=[t.id,t.other!].map(id=>surface(model.parts.find(m=>m.name===id)!));
  const options=intervals(t.after).slice(0,2).flatMap(({start,end,seeds})=>seeds.flatMap(index=>{
    model.apply(phaseAt(depths[index],0));
    const pen=t.after[index].pen!;
    const moves=pairMoves(model,t.id,t.other!,pen,depths[index],budget);
    const target=pen.reverse?a:b;
    const outer=moves.find(p=>p.id===target.mesh.name);
    if (!outer) return [];
    const indices=target.mesh.geometry.index!;
    const rest=atlas.find(m=>m.name===outer.id)!.geometry;
    return [0,1,2].flatMap(j=>[1,.5,.25].map(scale=>{
      const patch={...outer,start,end,vertex:indices.getX(3*pen.face+j),offsetMm:outer.offsetMm*scale};
      return {patch,target,move:bindPatch(target.mesh,patch,rest),next:t.after.slice()};
    }));
  }));
  // Include a low-amplitude alternative confined to the immediate
  // crest. The broader plateau can disturb contacts near an endpoint.
  const maximum=peak(t.after);
  if (maximum>=1) {
    const index=t.after.findIndex(r=>mm(r)===maximum);
    const depth=depths[index],pen=t.after[index].pen!;
    model.apply(phaseAt(depth,0));
    for (const move of pairMoves(model,t.id,t.other!,pen,depth,budget)) {
      const target=move.id===a.mesh.name?a:b;
      const indices=target.mesh.geometry.index!;
      const vertices=move.vertex===undefined?[0,1,2].map(j=>indices.getX(3*pen.face+j)):[move.vertex];
      for (const vertex of vertices) {
        const rest=atlas.find(m=>m.name===move.id)!.geometry;
        const patch={...move,vertex,offsetMm:move.offsetMm/8};
        options.push({patch,target,move:bindPatch(target.mesh,patch,rest),next:t.after.slice()});
      }
    }
  }
  evaluate(model,a,b,options);
  model.dispose();
  return options.filter(o=>improves(t,o.next))
    .sort((x,y)=>peak(x.next)-peak(y.next)||total(x.next)-total(y.next)||x.patch.offsetMm-y.patch.offsetMm)
    .map(o=>o.patch);
}

type Target=ReturnType<typeof surface>;
export function evaluate(model:ReturnType<typeof rig>,a:Target,b:Target,
  options:{patch:Patch;target:Target;move:ReturnType<typeof bindPatch>;next:Reading[]}[]) {
  const upper=model.meshes.find(m=>m.userData.label==='위팔뼈' && m.userData.side===a.mesh.userData.side)!;
  for (const [i,d] of depths.entries()) {
    const active=options.filter(o=>influence(o.patch,d));
    if (!active.length) continue;
    model.apply(phaseAt(d,0));
    for (const s of [a,b]) s.update();
    for (const target of [a,b]) {
      const positions=target.mesh.geometry.attributes.position.array;
      const saved=positions.slice();
      for (const o of active) {
        if (o.target!==target) continue;
        positions.set(saved);
        o.move(d,upper.matrix);
        target.update();
        const hit=crossings(a,b);
        o.next[i]=hit.value?{...hit,pen:penetration(a,b)}:hit;
      }
      positions.set(saved);
      target.update();
    }
  }
}

export function improves(t:Trace,next:Reading[]) {
  return peak(next)<=peak(t.after)-.05 && total(next)<total(t.after) && !regression(t,next);
}

// The two targets use the same arm transforms as the full rig. Bind only
// those meshes here so the finer grid does not re-pose the entire atlas.
export const fineGrid=Array.from({length:513},(_,i)=>i/512);
export function samplePair(report:Pick<Balanced,'exercise'|'radii'>,atlas:Mesh[],t:Trace,patches:Patch[]):Reading[] {
  const meshes=[t.id,t.other!].map(id=>{
    const source=atlas.find(m=>m.name===id)!;
    const copy=source.clone();
    copy.geometry=source.geometry.clone();
    return copy;
  });
  const [a,b]=meshes.map(surface);
  const pose=bindTargets(report.exercise,meshes,report.radii);
  const arms=exercises[report.exercise].arms;
  const side=a.mesh.userData.side as Side;
  const moves=patches.filter(p=>p.id===t.id||p.id===t.other)
    .map(p=>bindPatch(p.id===t.id?a.mesh:b.mesh,p));
  return fineGrid.map(d=>{
    pose(d);
    const upper=arms(d)[side].upper;
    for (const move of moves) move(d,upper);
    a.update();
    b.update();
    const hit=crossings(a,b);
    return hit.value?{...hit,pen:penetration(a,b)}:hit;
  });
}

// A finer target-only scan can still miss a new contact with a third
// structure. Sample the changed neighbourhood off both regular grids.
export const neighbourGrid=Array.from({length:64},(_,i)=>(16*i+7)/1024);
function neighbourRegression(report:Balanced,atlas:Mesh[],extra:Patch[]) {
  const ids=new Set(extra.map(p=>p.id));
  const grid=neighbourGrid.filter(d=>extra.some(p=>influence(p,d)));
  const scan=(patches:Patch[])=>measure(report.exercise,atlas,report.radii,patches,{grid,ids}).checks;
  const before=scan(report.patches);
  const after=scan([...report.patches,...extra]);
  return before.some(({id,kind,other,values},j)=>
    regression({id,kind,other,before:[],after:values},after[j].values));
}

export function optimize(report:Balanced,atlas:Mesh[]) {
  const curves:{id:string;other:string;balanced:Reading[];after:Reading[]}[]=[];
  const ids=new Set(report.traces.filter(t=>t.kind==='volume').map(t=>t.id));
  const steps:{id:string;other:string;patch:Patch;beforeMm:number;afterMm:number}[]=[];
  const stops:{id:string;other:string;reason:string;attempts:number}[]=[];
  let current=report;
  for (const side of sides) {
    const target=current.traces.filter(t=>t.kind==='muscle' && ids.has(t.other!) &&
      report.structures[t.id].side===side && peak(t.after)>=1)
      .sort((a,b)=>peak(b.after)-peak(a.after))[0];
    if (!target) continue;
    const j=current.traces.indexOf(target);
    const balanced=samplePair(current,atlas,target,current.patches);
    let after=balanced;
    // Recompute the worst interval after each accepted move. Before
    // committing, check every neighbour and the cumulative change too.
    // Every accepted step lowers the non-negative peak by at least
    // 0.05 mm on both grids. Stop when no ranked move survives.
    let attempts=0;
    for (;;) {
      const t=current.traces[j];
      const options=rank(current,atlas,t);
      let accepted=false;
      let reason='no-candidate';
      for (const patch of options.slice(0,4)) {
        attempts++;
        const patches=[...current.patches,patch];
        const {checks}=measure(report.exercise,atlas,current.radii,patches,{base:current.traces,extra:[patch]});
        reason='audit';
        if (checks.some((c,i)=>regression(current.traces[i],c.values)||regression(report.traces[i],c.values))) continue;
        const next=checks[j].values;
        if (!improves(t,next)) continue;
        reason='peak';
        const fine=samplePair(current,atlas,t,patches);
        if (!improves({...t,after},fine) || regression({...t,after:balanced},fine)) continue;
        reason='neighbour';
        if (neighbourRegression(report,atlas,patches.slice(report.patches.length)
          .filter(p=>report.structures[p.id].side===side))) continue;
        after=fine;
        steps.push({id:t.id,other:t.other!,patch,beforeMm:peak(t.after),afterMm:peak(next)});
        current={...current,patches,traces:current.traces.map((s,i)=>({...s,after:checks[i].values}))};
        accepted=true;
        break;
      }
      if (!accepted) {
        stops.push({id:t.id,other:t.other!,reason,attempts});
        break;
      }
    }
    curves.push({id:target.id,other:target.other!,balanced,after});
  }
  return {...current,steps,stops,curves,fineGrid,neighbourGrid,balancedPatches:report.patches,
    traces:current.traces.map((t,i)=>({...t,balanced:report.traces[i].after}))};
}
export type Optimized=ReturnType<typeof optimize>;
