import type { Mesh } from 'three';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { depths, type Reading } from './audit';
import { mm, pairMoves } from './balance';
import { maximum, movementMaximum } from './maximum';
import { bindPatch, fits, type Patch } from './patch';
import { penetration } from './penetration';
import { rig, sides } from './rig';
import { fineGrid } from './sequence';
import { chooseEdits, type reshape } from './shape';
import { crossings, surface } from './surface';

type Report=ReturnType<typeof reshape>;
type Curve=Report['curves'][number];
const peak=(rows:Reading[])=>Math.max(...rows.map(mm));
type Pose={depth:number;reading:Reading;limit:number};

// Each grid has its own peak. Retain nearby poses from both grids,
// including the other side of a change of closest face.
export function peakWindows(series:{grid:number[];values:Reading[]}[],margin=.08) {
  const points:Pose[]=[];
  for (const {grid,values} of series) {
    const max=peak(values);
    for (const [i,reading] of values.entries()) {
      if (mm(reading)>=max-margin && reading.pen) points.push({depth:grid[i],reading,limit:max});
    }
  }
  const groups:Pose[][]=[];
  for (const p of points.sort((a,b)=>a.depth-b.depth)) {
    const last=groups.at(-1);
    if (last && p.depth-last.at(-1)!.depth<=.05) last.push(p);
    else groups.push([p]);
  }
  return groups.map(rows=>{
    const start=rows[0].depth,end=rows.at(-1)!.depth;
    const seeds:Pose[]=[];
    for (const row of rows.slice().sort((a,b)=>mm(b.reading)-mm(a.reading))) {
      const p=row.reading.pen!;
      if (!seeds.some(({reading:{pen:q}})=>q!.reverse===p.reverse && q!.vertex===p.vertex && q!.face===p.face))
        seeds.push(row);
    }
    return {start,end,rows,seeds:seeds.slice(0,6)};
  });
}
type Window=ReturnType<typeof peakWindows>[number];

function rank(r:Report,atlas:Mesh[],c:Curve,w:Window,short=false) {
  const model=rig(r.exercise,atlas,r.radii,r.patches);
  const [a,b]=[c.id,c.other].map(id=>surface(model.meshes.find(m=>m.name===id)!));
  const upper=model.meshes.find(m=>m.userData.label==='위팔뼈' && m.userData.side===a.mesh.userData.side)!;
  const budget=new Map(model.parts.map(m=>[m.name,.5]));
  const {end,seeds,rows}=w;
  const start=short?Math.max(w.start,seeds[0].depth-1/512):w.start;
  const patches:Patch[]=[];
  for (const {depth,reading} of seeds) {
    model.apply(phaseAt(depth,0));
    for (const p of pairMoves(model,c.id,c.other,reading.pen!,depth,budget)) {
      const target=p.id===c.id?a:b;
      const corners=p.vertex===undefined?[0,1,2].map(j=>target.mesh.geometry.index!.getX(3*p.face+j)):[p.vertex];
      for (const vertex of corners) {
        if (patches.some(q=>q.id===p.id && q.vertex===vertex && q.direction.reduce((s,v,i)=>s+v*p.direction[i],0)>.99)) continue;
        for (const offsetMm of (short?[.125,.0625,.03125]:[.5,.25,.125,.0625])) {
          const patch:Patch={...p,vertex,offsetMm,radiusMm:2,crest:true,sweep:short?'short':true,start,end};
          if (fits(patch,r.patches)) patches.push(patch);
        }
      }
    }
  }
  const ops=new Map(patches.map(p=>{
    const t=p.id===c.id?a:b;
    const move=bindPatch(t.mesh,p,atlas.find(m=>m.name===p.id)!.geometry);
    return [p,(d:number)=>move(d,upper.matrix)];
  }));
  const samples=[...new Set([...seeds,rows[0],rows.at(-1)!,rows[Math.floor(rows.length/2)]])];
  const fineMax=peak(c.after);
  const frames=samples.map(({depth,reading,limit})=>{
    model.apply(phaseAt(depth,0));
    const matrix=upper.matrix.clone();
    const reset=[a,b].map(t=>{
      const pos=t.mesh.geometry.attributes.position.array;
      const saved=pos.slice(),transform=t.mesh.matrix.clone();
      return ()=>{pos.set(saved);t.mesh.matrix.copy(transform);};
    });
    return (extra:Patch[])=>{
      upper.matrix.copy(matrix);
      for (const restore of reset) restore();
      for (const p of extra) ops.get(p)!(depth);
      a.update();b.update();
      if (crossings(a,b).value>reading.value) return -Infinity;
      const measured=penetration(a,b);
      return measured && measured.mm<=mm(reading)+1e-6?(short?fineMax:limit)-measured.mm:-Infinity;
    };
  });
  const score=(extra:Patch[])=>{
    const gains=frames.map(frame=>frame(extra));
    return {extra,gain:Math.min(...gains),cost:extra.reduce((sum,p)=>sum+p.offsetMm,0)};
  };
  const order=(a:ReturnType<typeof score>,b:ReturnType<typeof score>)=>b.gain-a.gain||a.cost-b.cost;
  const singles=patches.map(p=>score([p])).filter(t=>t.gain>=0).sort(order);
  const top=singles.filter((t,i)=>singles.findIndex(s=>s.extra[0].id===t.extra[0].id &&
    s.extra[0].vertex===t.extra[0].vertex)===i).slice(0,6);
  const doubles=top.flatMap(({extra:[p],gain:first},i)=>top.slice(i+1).flatMap(({extra:[q],gain:second})=>{
    if (p.id===q.id && p.vertex===q.vertex) return [];
    if (!fits(q,[...r.patches,p])) return [];
    if (!short) return [score([p,q])];
    const joint=score([p,q]);
    return joint.gain>Math.max(first,second)+.001?[joint]:[];
  }));
  model.dispose();
  return [...singles,...doubles].filter(t=>t.gain>=(short?.01:.02)).sort(order);
}

export function sweep(report:Report,atlas:Mesh[]) {
  let current=report;
  const sweeps:{id:string;other:string;beforeMm:number;afterMm:number;extra:Patch[];attempts:number;reason?:string}[]=[];
  for (const side of sides) {
    const curve=current.curves.filter(t=>current.structures[t.id].side===side && peak(t.after)>=1)
      .sort((a,b)=>peak(b.after)-peak(a.after))[0];
    if (!curve) continue;
    const {id,other}=curve;
    const match=(t:{id:string;other?:string})=>t.id===id && t.other===other;
    const trace=current.traces.find(t=>t.kind==='muscle' && match(t))!;
    const beforeMm=peak(curve.after);
    const series=[{grid:depths,values:trace.after},{grid:fineGrid,values:curve.after}];
    let windows=peakWindows(series);
    if (windows.some(w=>w.end-w.start>.1)) windows=peakWindows(series,.03);
    let next=current,attempts=0;
    for (const w of windows) {
      // Try a short, low-amplitude correction around a face switch
      // when the longer taper would also disturb nearby contacts.
      for (const short of [false,true]) {
        if (short && (w.seeds.length<2 || w.end-w.start>.01)) break;
        const options=rank(next,atlas,curve,w,short);
        const result=chooseEdits(next,atlas,options,w.seeds.map(p=>p.depth),24,(traces,curves)=>{
          const fine=curves.find(match)!.after,standard=traces.find(t=>t.kind==='muscle'&&match(t))!.after;
          return w.rows.every(p=>{
            const i=depths.indexOf(p.depth);
            const v=i>=0?standard[i]:fine[fineGrid.indexOf(p.depth)];
            return mm(v)<=p.limit-(short?.002:.02);
          });
        });
        attempts+=result.attempts;
        if (result.updated) {
          next=result.updated;
          break;
        }
      }
    }
    const afterMm=peak(next.curves.find(match)!.after);
    if (afterMm<=beforeMm-.01 && peak(next.traces.find(t=>t.kind==='muscle'&&match(t))!.after)<=peak(trace.after)-.002) {
      sweeps.push({id,other,beforeMm,afterMm,extra:next.patches.slice(current.patches.length),attempts});
      current=next;
    } else sweeps.push({id,other,beforeMm,afterMm:beforeMm,extra:[],attempts,reason:'peak'});
  }
  return {...current,sweeps};
}

export function optimizeMovement(report:Report,atlas:Mesh[]) {
  const updated=sweep(report,atlas);
  const extra=updated.patches.slice(report.patches.length);
  const standard={before:maximum(report.traces),after:maximum(updated.traces)};
  const fine=movementMaximum(report,atlas,extra);
  return finish(report,updated,{standard,fine});
}

type Change={before:ReturnType<typeof maximum>;after:ReturnType<typeof maximum>};
function lowered({before,after}:Change,margin:number) {
  return !!before && !!after && after.mm<=before.mm-margin;
}

export function finish(report:Report,updated:ReturnType<typeof sweep>,
  maxima:{standard:Change;fine:ReturnType<typeof movementMaximum>}) {
  // Commit all sides and intervals together. A local win cannot mask
  // an unchanged maximum in another pair or on the opposite side.
  const accepted=lowered(maxima.standard,.002) && lowered(maxima.fine,.01);
  const current=accepted?updated:report;
  const sweeps=updated.sweeps.map(s=>accepted||!s.extra.length?s:
    {...s,afterMm:s.beforeMm,extra:[],reason:'movement'});
  const curves=current.curves.map((c,i)=>({...c,preSweep:report.curves[i].after}));
  const shapes=current.shapes.map(g=>({...g,pairs:g.pairs.map(p=>{
    const t=current.traces.find(t=>t.kind==='muscle' && t.id===p.id && t.other===p.other)!;
    return {...p,afterMm:mm(t.after[g.index])};
  })}));
  const {standard,fine}=maxima;
  return {...current,shapes,sweeps,curves,maxima:accepted?maxima:{
    standard:{...standard,after:standard.before},fine:{...fine,after:fine.before},
  }};
}
