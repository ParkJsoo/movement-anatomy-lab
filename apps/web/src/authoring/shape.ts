import type { Mesh } from 'three';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { depths, inspector, limits, type Reading, type Trace } from './audit';
import { mm, pairMoves, regression } from './balance';
import { bindPatch, fits, influence, shapeReach, type Patch } from './patch';
import { penetration } from './penetration';
import type { relieve } from './residual';
import { rig, sides, type Side } from './rig';
import { fineGrid } from './sequence';
import { validationDepths } from './resolve';
import { crossings, surface } from './surface';

// Self-crossings can appear between fineGrid samples. Keep the 64
// independent volume validation poses out of candidate selection.
export const shapeGrid=Array.from({length:2049},(_,i)=>i/2048).filter(d=>!validationDepths.includes(d));

type Report=ReturnType<typeof relieve>;
type Contact=Report['traces'][number] & {other:string};
const peak=(rows:Reading[])=>Math.max(...rows.map(mm));

// A moving closest face is fine, but a switch of the internal vertex
// or a sharp change in exit direction makes a shared offset unreliable.
function stablePose(a:Trace,b:Trace) {
  let index=-1,best=-1;
  for (const [j,d] of depths.entries()) {
    const sum=mm(a.after[j])+mm(b.after[j]);
    if (sum<=best || Math.min(mm(a.after[j]),mm(b.after[j]))<3) continue;
    const stable=[a,b].every(t=>{
      const p=t.after[j].pen!;
      return depths.every((x,i)=>{
        if (Math.abs(d-x)>=shapeReach(d)) return true;
        const q=t.after[i].pen;
        return q && p.reverse===q.reverse && p.vertex===q.vertex &&
          p.nearestMm.reduce((s,v,k)=>s+(v-p.insideMm[k])*(q.nearestMm[k]-q.insideMm[k]),0)>.6*p.mm*q.mm;
      });
    });
    if (stable) { index=j; best=sum; }
  }
  return index;
}

export function clusters(r:Pick<Report,'traces'|'structures'>,side:Side) {
  const shared=new Set(r.traces.filter(t=>t.kind==='volume' && r.structures[t.id].side===side).map(t=>t.id));
  const contacts=r.traces.filter(t=>t.kind==='muscle' && shared.has(t.id) && shared.has(t.other!) && peak(t.after)>=3)
    .sort((a,b)=>peak(b.after)-peak(a.after)) as Contact[];
  return contacts.flatMap((a,i)=>contacts.slice(i+1).flatMap(b=>{
    const ids=[a.id,a.other,b.id,b.other];
    const hub=ids.find((id,j)=>ids.indexOf(id)!==j);
    if (!hub || new Set(ids).size!==3) return [];
    const index=stablePose(a,b);
    if (index<0) return [];
    const leaves=[a,b].map(t=>t.id===hub?t.other:t.id);
    return [{hub,leaves,edges:[a,b],index,score:mm(a.after[index])+mm(b.after[index])}];
  })).sort((x,y)=>y.score-x.score);
}
type Cluster=ReturnType<typeof clusters>[number];

export function merit(a:number,b:number) {
  return Math.min(a,b)>=.05?Math.min(a,b)+(a+b)/4:0;
}

// The middle surface is shared. Evaluate each choice for it against
// both leaves, then combine compatible responses and rank the triples.
function rank(r:Report,atlas:Mesh[],c:Cluster) {
  const {hub,leaves,edges,index}=c;
  const d=depths[index],ids=[hub,...leaves];
  const model=rig(r.exercise,atlas,r.radii,r.patches);
  const parts=ids.map(id=>surface(model.parts.find(m=>m.name===id)!));
  const upper=model.meshes.find(m=>m.userData.label==='위팔뼈' && m.userData.side===parts[0].mesh.userData.side)!;
  model.apply(phaseAt(d,0));
  const budget=new Map(ids.map(id=>[id,.5]));
  const seeds=edges.flatMap(t=>pairMoves(model,t.id,t.other,t.after[index].pen!,d,budget));
  const choices=parts.map(target=>{
    const mesh=target.mesh,rest=atlas.find(m=>m.name===mesh.name)!.geometry;
    const saved=mesh.geometry.attributes.position.array.slice();
    const options=seeds.filter(s=>s.id===mesh.name).flatMap(s=>{
      const vertices=s.vertex===undefined?[0,1,2].map(j=>mesh.geometry.index!.getX(s.face*3+j)):[s.vertex];
      return vertices.flatMap(vertex=>[3,6].flatMap(radiusMm=>[.5,.125,.03125].map(offsetMm=>
        ({...s,vertex,radiusMm,offsetMm,crest:true}))));
    }).filter(p=>fits(p,r.patches));
    const pose=(p?:Patch)=>{
      mesh.geometry.attributes.position.array.set(saved);
      if (p) bindPatch(mesh,p,rest)(d,upper.matrix);
      target.update();
    };
    return {options,pose};
  });
  const response=(k:number)=>{
    const a=parts[0],b=parts[k+1],ref=edges[k].after[index];
    if (crossings(a,b).value>ref.value) return;
    const measured=penetration(a,b);
    if (measured) return mm(ref)-measured.mm;
  };
  // Compare to removing each displacement. An inactive or redundant
  // third surface must not count as joint progress.
  choices[0].pose();
  const solo=leaves.map((_,k)=>choices[k+1].options.map(p=>{
    choices[k+1].pose(p);
    return response(k);
  }));
  const trials:{extra:Patch[];score:number;cost:number}[]=[];
  for (const center of choices[0].options) {
    choices[0].pose(center);
    const results=leaves.map((_,k)=>{
      const leaf=choices[k+1];
      leaf.pose();
      const single=response(k);
      return leaf.options.flatMap((p,i)=>{
        leaf.pose(p);
        const gain=response(k);
        if (gain===undefined || gain<.05 || (single!==undefined && gain<single+.005)) return [];
        return [{p,gain,without:solo[k][i]}];
      });
    });
    for (const a of results[0]) for (const b of results[1]) {
      const score=merit(a.gain,b.gain);
      if (a.without!==undefined && b.without!==undefined && score<=merit(a.without,b.without)+.005) continue;
      const extra=[center,a.p,b.p];
      trials.push({extra,score,cost:extra.reduce((s,p)=>s+p.offsetMm*p.offsetMm*p.radiusMm!**2,0)});
    }
  }
  model.dispose();
  return trials.sort((a,b)=>b.score-a.score||a.cost-b.cost);
}

type Inspection=ReturnType<typeof inspector>;
type Check=Inspection['checks'][number];
export function conflict(c:Pick<Check,'kind'>,a:Reading,b:Reading) {
  if (!Number.isFinite(a.value)||!Number.isFinite(b.value)) throw Error('Non-finite shape measurement');
  if (b.value>=limits[c.kind] && a.value<limits[c.kind]) return 'flag';
  if (c.kind==='fold'||c.kind==='bone'||c.kind==='muscle') {
    if (b.value>a.value) return 'faces';
    if (b.value && a.pen && !b.pen) return 'unsampled';
    if (mm(b)>mm(a)+1e-6) return 'deeper';
  }
}

// A small offset can move the instant when a fold starts or ends.
// Compare the intervening poses even if both endpoint counts agree
// between the trial and its baseline.
export function foldTransitions(grid:number[],counts:number[]) {
  const sorted=grid.map((x,i)=>({x,count:counts[i]})).sort((a,b)=>a.x-b.x);
  return sorted.flatMap(({x,count},i)=>{
    const prev=sorted[i-1];
    if (!prev || prev.count===count) return [];
    return [1,2,3].map(k=>prev.x+(x-prev.x)*k/4).filter(d=>!validationDepths.includes(d));
  });
}

// All trials in a batch have the same temporal support. Reuse the
// posed atlas and compare every edited interaction with its baseline.
export function chooseEdits<R extends Report>(r:R,atlas:Mesh[],trials:{extra:Patch[]}[],
  seeds:number[],limit:number,accept:(traces:R['traces'],curves:R['curves'])=>boolean) {
  const total=trials.length;
  if (!total) return {total,attempts:0,reason:'no-candidate'};
  const ids=new Set(trials.flatMap(t=>t.extra.map(p=>p.id)));
  const grid=[...new Set([...seeds,...depths,...shapeGrid])].filter(x=>influence(trials[0].extra[0],x));
  const {model,surfaces,checks}=inspector(r.exercise,atlas,r.radii,r.patches,{ids,grid});
  const upper=model.meshes.find(m=>m.userData.label==='위팔뼈' && m.userData.side===r.structures[trials[0].extra[0].id].side)!;
  const base:Reading[][]=[];
  const order=grid.map((_,i)=>i);
  let attempts=0,reason='no-candidate';
  try {
    while (trials.length && attempts<limit) {
      attempts++;
      const {extra}=trials[0];
      const edits=[...new Set(extra.map(p=>p.id))].map(id=>{
        const moves=extra.filter(p=>p.id===id);
        const s=surfaces.find(v=>v.mesh.name===id)!;
        const rest=atlas.find(m=>m.name===id)!.geometry;
        const bound=moves.map(p=>bindPatch(s.mesh,p,rest));
        return {s,apply:(x:number)=>bound.forEach(move=>move(x,upper.matrix))};
      });
      let failed:Check|undefined;
      for (const i of order) {
        const x=grid[i];
        model.apply(phaseAt(x,0));
        for (const s of surfaces) s.update();
        base[i]??=checks.map(check=>check.read());
        for (const {s,apply} of edits) {
          apply(x);
          s.update();
        }
        for (const [j,check] of checks.entries()) {
          const v=check.read();
          const issue=conflict(check,base[i][j],v);
          if (issue) {
            failed=check;
            reason=issue;
            break;
          }
          check.values[i]=v;
        }
        if (failed) {
          order.splice(order.indexOf(i),1);
          order.unshift(i);
          break;
        }
      }
      if (!failed) {
        for (const {s,apply} of edits) {
          const j=checks.findIndex(t=>t.id===s.mesh.name && t.kind==='fold');
          const check=checks[j];
          const transitions=foldTransitions(grid,base.map(row=>row[j].value));
          for (const x of transitions) {
            model.apply(phaseAt(x,0));
            s.update();
            const before=check.read();
            apply(x);
            s.update();
            const issue=conflict(check,before,check.read());
            if (issue) {
              failed=check;
              reason=issue;
              break;
            }
          }
          if (failed) break;
        }
      }
      if (failed) {
        // The same choices on the failed interaction give the same
        // readings regardless of the remaining surface's shape.
        const bad=extra.filter(p=>p.id===failed!.id||p.id===failed!.other);
        trials=trials.filter(t=>{
          const related=t.extra.filter(p=>p.id===failed!.id||p.id===failed!.other);
          return related.length!==bad.length || related.some((p,i)=>p!==bad[i]);
        });
        continue;
      }
      const update=(id:string,other:string|undefined,kind:Trace['kind'],samples:Reading[],times:number[])=>{
        const row=checks.find(s=>s.id===id && s.other===other && s.kind===kind);
        return row?times.map((x,i)=>row.values[grid.indexOf(x)]??samples[i]):samples;
      };
      const traces=r.traces.map(t=>({...t,after:update(t.id,t.other,t.kind,t.after,depths)}));
      const curves=r.curves.map(t=>({...t,after:update(t.id,t.other,'muscle',t.after,fineGrid)}));
      if (!accept(traces,curves) ||
          traces.some(t=>regression({...t,after:t.balanced},t.after)) ||
          curves.some(t=>regression({...t,kind:'muscle',before:[],after:t.balanced},t.after))) {
        reason='audit';
        trials.shift();
        continue;
      }
      const updated={...r,traces,curves,patches:[...r.patches,...extra]};
      return {total,attempts,updated,extra};
    }
    return {total,attempts,reason};
  } finally {
    model.dispose();
  }
}

function search(r:Report,atlas:Mesh[],c:Cluster) {
  const d=depths[c.index];
  const changes=(traces:Report['traces'])=>c.edges.map(t=>({id:t.id,other:t.other,beforeMm:mm(t.after[c.index]),
    afterMm:mm(traces[r.traces.indexOf(t)].after[c.index])}));
  const result=chooseEdits(r,atlas,rank(r,atlas,c),[d],12,
    traces=>changes(traces).every(p=>p.beforeMm-p.afterMm>=.05));
  if (!result.updated) return {...result,accepted:undefined};
  const {total,attempts,updated,extra}=result;
  return {total,attempts,updated,accepted:{hub:c.hub,depth:d,index:c.index,pairs:changes(updated.traces),extra,total,attempts}};
}

export function reshape(report:Report,atlas:Mesh[]) {
  let current=report;
  const shapes:NonNullable<ReturnType<typeof search>['accepted']>[]=[];
  const skippedShapes:{hub:string;leaves:string[];depth:number;reason:string;attempts:number;total:number}[]=[];
  for (const side of sides) {
    const options=clusters(current,side);
    const distinct=options.filter((c,i)=>options.findIndex(v=>v.hub===c.hub)===i);
    for (const c of distinct.slice(0,4)) {
      const result=search(current,atlas,c);
      if (result.updated) {
        shapes.push(result.accepted);
        current=result.updated;
        break;
      }
      skippedShapes.push({hub:c.hub,leaves:c.leaves,depth:depths[c.index],reason:result.reason,attempts:result.attempts,total:result.total});
    }
  }
  const traces=current.traces.map((t,i)=>({...t,prior:shapes.some(g=>g.pairs.some(p=>
    t.kind==='muscle' && p.id===t.id && p.other===t.other))?report.traces[i].after:undefined}));
  return {...current,traces,shapes,skippedShapes};
}
