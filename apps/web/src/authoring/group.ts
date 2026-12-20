import { Vector3, type Mesh } from 'three';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { depths, measure, type Reading } from './audit';
import { mm, pairMoves, regression } from './balance';
import { bindPatch, influence, reach, type Patch } from './patch';
import { rig } from './rig';
import { fineGrid, improves, neighbourGrid, samplePair, type Optimized } from './sequence';
import { crossings, surface } from './surface';

type Check=ReturnType<typeof measure>['checks'][number];
type Conflict={id:string;depth:number;before:number;solo:number};
type Curve=Optimized['curves'][number];
const peak=(rs:Reading[])=>Math.max(...rs.map(mm));
const grids=[neighbourGrid,fineGrid,depths];

// Charge the full amount even for a partially overlapping taper. An
// adjustment at the opposite end of the motion may have disjoint support.
export function fits(p:Patch,previous:Patch[]) {
  const used=previous.filter(q=>q.id===p.id &&
    Math.max(q.start-p.end,p.start-q.end)<reach(p)+reach(q));
  return used.reduce((s,q)=>s+q.offsetMm,p.offsetMm)<=2;
}

function primary(report:Optimized,atlas:Mesh[],curve:Curve) {
  const maximum=peak(curve.after);
  if (maximum<1) return;
  const index=curve.after.findIndex(r=>mm(r)===maximum);
  const depth=fineGrid[index], pen=curve.after[index].pen!;
  const {id,other}=curve;
  const model=rig(report.exercise,atlas,report.radii,report.patches);
  model.apply(phaseAt(depth,0));
  const [,outer]=pairMoves(model,id,other,pen,depth,new Map([[id,.25],[other,.25]]));
  const mesh=model.parts.find(m=>m.name===outer.id)!;
  const nearest=new Vector3().fromArray(pen.nearestMm).multiplyScalar(.001);
  const distance=(i:number)=>new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i)
    .applyMatrix4(mesh.matrix).distanceToSquared(nearest);
  const vertex=[0,1,2].map(j=>mesh.geometry.index!.getX(3*outer.face+j)).sort((a,b)=>distance(a)-distance(b))[0];
  model.dispose();
  return {...outer,vertex,crest:true};
}

function window(p:Patch) {
  const grid=[...new Set(grids.flat())].filter(d=>influence({...p,crest:false},d));
  const indices=grids.map(g=>grid.flatMap((d,i)=>g.includes(d)?[i]:[]));
  return {grid,indices};
}

function worse(check:Check,next:Reading[],indices:number[][]) {
  for (const group of indices) {
    const reason=regression({...check,before:[],after:group.map(i=>check.values[i])},group.map(i=>next[i]));
    if (reason) return reason;
  }
}

// Seed offsets from newly intersecting face pairs, even if there were
// already many unrelated crossings between these same two structures.
function companion(report:Optimized,atlas:Mesh[],p:Patch,conflict:Conflict,base:Check) {
  const {id,depth,before}=conflict;
  const model=rig(report.exercise,atlas,report.radii,report.patches);
  const [a,b]=[p.id,id].map(name=>surface(model.parts.find(m=>m.name===name)!));
  const upper=model.meshes.find(m=>m.userData.label==='위팔뼈' && m.userData.side===b.mesh.userData.side)!;
  const apply=bindPatch(a.mesh,p);
  const pose=(d:number)=>{
    model.apply(phaseAt(d,0));
    apply(d,upper.matrix);
    a.update();
    b.update();
  };
  model.apply(phaseAt(depth,0));
  a.update();
  b.update();
  const existing=new Set<string>();
  crossings(a,b,(x,y)=>existing.add(x+'-'+y));
  pose(depth);
  const added:{x:number;y:number}[]=[];
  crossings(a,b,(x,y)=>{if (!existing.has(x+'-'+y)) added.push({x,y});});
  const inverse=upper.matrix.clone().invert();
  const rest=atlas.find(m=>m.name===id)!.geometry;
  const positions=b.mesh.geometry.attributes.position.array;
  const options:{patch:Patch;move:ReturnType<typeof bindPatch>;counts:number[]}[]=[];
  const vertices=new Set<number>();
  for (const {x,y} of added) {
    const normal=a.faces[x].normal.clone().transformDirection(inverse).toArray();
    for (let j=0;j<3;j++) {
      const vertex=b.mesh.geometry.index!.getX(3*y+j);
      if (vertices.has(vertex)) continue;
      vertices.add(vertex);
      for (const axis of [normal,p.direction]) for (const scale of [1/16,1/4,1,2,-1/16,-1/4,-1,-2]) {
        const patch={...p,id,other:p.id,face:y,vertex,crest:false,compact:true,
          direction:axis.map(v=>v*Math.sign(scale)),offsetMm:p.offsetMm*Math.abs(scale)};
        if (fits(patch,report.patches)) options.push({patch,move:bindPatch(b.mesh,patch,rest),counts:[]});
      }
    }
    if (vertices.size>=6) break;
  }
  const {grid,indices}=window(p);
  let remaining=options;
  // Discard options that fail at the original problem pose first.
  for (const i of [grid.indexOf(depth),...grid.flatMap((d,i)=>d===depth?[]:[i])]) {
    if (!remaining.length) break;
    pose(grid[i]);
    const saved=positions.slice();
    remaining=remaining.filter(o=>{
      positions.set(saved);
      o.move(grid[i],upper.matrix);
      b.update();
      o.counts[i]=crossings(a,b).value;
      return grid[i]!==depth || o.counts[i]<=before;
    });
  }
  model.dispose();
  return chooseCompanion(remaining,base.values,indices);
}

export function chooseCompanion(options:{patch:Patch;counts:number[]}[],base:Reading[],indices:number[][]) {
  const increases=(counts:number[])=>counts.filter((v,i)=>v>base[i].value).length;
  return options.slice().sort((a,b)=>a.patch.offsetMm-b.patch.offsetMm || increases(a.counts)-increases(b.counts))
    .find(o=>indices.every(group=>group.reduce((s,i)=>s+o.counts[i]-base[i].value,0)<=0))?.patch;
}

function attempt(report:Optimized,atlas:Mesh[],curve:Curve) {
  const p=primary(report,atlas,curve);
  if (!p) return {reason:'below-threshold'};
  if (!fits(p,report.patches)) return {reason:'budget'};
  const {id,other}=curve;
  const t=report.traces.find(t=>t.kind==='muscle'&&t.id===id&&t.other===other)!;
  const fine=samplePair(report,atlas,t,[...report.patches,p]);
  if (!improves({...t,after:curve.after},fine) || regression({...t,after:curve.balanced},fine))
    return {reason:'peak'};
  const {grid,indices}=window(p);
  const scan=(ids:Set<string>,extra:Patch[])=>measure(report.exercise,atlas,report.radii,
    [...report.patches,...extra],{grid,ids}).checks;
  const primaryId=new Set([p.id]);
  const base=scan(primaryId,[]),solo=scan(primaryId,[p]);
  const shared=new Set(report.traces.filter(t=>t.kind==='volume').map(t=>t.id));
  const conflicts:Conflict[]=[];
  const extra:Patch[]=[p];
  for (const [j,c] of base.entries()) {
    const values=solo[j].values;
    const reason=worse(c,values,indices);
    if (!reason) continue;
    const peer=c.id===p.id?c.other:c.id;
    if (reason!=='faces'||c.kind!=='muscle'||!peer||peer===p.other||!shared.has(peer)) return {reason};
    const delta=(i:number)=>values[i].value-c.values[i].value;
    const k=values.reduce((best,_,i)=>delta(i)>delta(best)?i:best,0);
    const conflict={id:peer,depth:grid[k],before:c.values[k].value,solo:values[k].value};
    const move=companion(report,atlas,p,conflict,c);
    if (!move) return {reason:'neighbour'};
    conflicts.push(conflict);
    extra.push(move);
  }
  if (extra.length<3) return {reason:'insufficient-neighbours'};

  // Recheck the entire group atomically, including contacts between
  // companions, bone, self-crossings, attachment probes and strain.
  const ids=new Set(extra.map(p=>p.id));
  const previous=scan(ids,[]),next=scan(ids,extra);
  for (const [j,c] of previous.entries()) {
    const reason=worse(c,next[j].values,indices);
    if (reason) return {reason};
  }
  const patches=[...report.patches,...extra];
  const {checks}=measure(report.exercise,atlas,report.radii,patches,{base:report.traces,extra});
  for (const [j,s] of report.traces.entries()) {
    if (regression(s,checks[j].values)||regression({...s,after:s.balanced},checks[j].values)) return {reason:'audit'};
  }
  const traces=report.traces.map((s,j)=>({...s,after:checks[j].values}));
  if (!improves(t,traces[report.traces.indexOf(t)].after)) return {reason:'audit-peak'};
  const curves=report.curves.map(c=>c===curve?{...c,after:fine}:c);
  const contacts=conflicts.map(c=>{
    const check=next.find(s=>s.kind==='muscle'&&((s.id===p.id&&s.other===c.id)||(s.id===c.id&&s.other===p.id)))!;
    return {...c,after:check.values[grid.indexOf(c.depth)].value};
  });
  return {updated:{...report,patches,traces,curves},group:{id,other,extra,contacts,beforeMm:peak(curve.after),afterMm:peak(fine)}};
}

export function coordinate(report:Optimized,atlas:Mesh[]) {
  const groups:NonNullable<ReturnType<typeof attempt>['group']>[]=[];
  const skipped:{id:string;other:string;reason:string}[]=[];
  let current=report;
  for (const curve of report.curves) {
    const result=attempt(current,atlas,curve);
    if (result.updated) {
      current=result.updated;
      groups.push(result.group);
    } else skipped.push({id:curve.id,other:curve.other,reason:result.reason});
  }
  return {...current,groups,skipped,intervalPatches:report.patches};
}
