import type { Mesh } from 'three';
import { phaseAt } from '../anatomy/fullBody/cycle';
import type { Radii } from '../anatomy/fullBody/armProfiles';
import { type Audit, depths, limits, measure, summary } from './audit';
import { volume } from './fit';
import { bindTargets, rig, type Exercise } from './rig';
import { bindPatch, influence, type Patch } from './patch';
import { surface, crossings } from './surface';

type Trial = {offset:number;hits:number;facePairs:number;regress:number;unresolved:number};

// Face counts are a geometric safeguard, not penetration depth. A shorter
// contact interval cannot justify more total crossings with the obstacle
// and the edited surface itself over that same window.
export function selectOffset(trials:Trial[]) {
  const base=trials.find(t=>t.offset===0)!;
  const acceptable=trials.filter(t=>!t.regress && !t.unresolved &&
    t.hits<base.hits && t.facePairs<base.facePairs);
  acceptable.sort((a,b)=>a.hits-b.hits || a.offset-b.offset);
  return acceptable[0]?.offset??0;
}

// Treat a new transverse crossing as a seed, not a waypoint to jump to.
// Transport the difference of the two face normals in upper-arm coordinates.
// Choose one offset for the whole interval; prefer less motion on ties.
export function propose(report:Audit,atlas:Mesh[],radii:Radii) {
  const model=rig(report.exercise,atlas,radii);
  const patches:Patch[]=[];
  for (const trace of report.traces) {
    if (trace.kind!=='muscle' && trace.kind!=='bone') continue;
    const indices=depths.map((_,i)=>i).filter(i=>trace.after[i].value>=limits[trace.kind] && !trace.before[i].value);
    if (!indices.length || patches.some(p=>p.id===trace.id)) continue;
    const mesh=model.parts.find(m=>m.name===trace.id)!;
    const other=model.meshes.find(m=>m.name===trace.other)!;
    const upper=model.meshes.find(m=>m.userData.label==='위팔뼈' && m.userData.side===mesh.userData.side)!;
    const mid=indices[Math.floor(indices.length/2)];
    model.apply(phaseAt(depths[mid],0));
    const a=surface(mesh), b=surface(other);
    const [first,second]=trace.after[mid].faces!;
    const inverse=upper.matrix.clone().invert();
    const direction=b.faces[second].normal.clone().sub(a.faces[first].normal).transformDirection(inverse);
    const patch:Patch={id:mesh.name,other:other.name,face:first,start:depths[indices[0]],end:depths[indices.at(-1)!],
      direction:direction.toArray(),offsetMm:0};
    const rest=atlas.find(m=>m.name===mesh.name)!;
    const posed=mesh.geometry.attributes.position.array;
    const saved=posed.slice();
    const move=bindPatch(mesh,patch,rest.geometry);
    const trials=[0,.1,.25,.5,1,1.5,2].map(offset=>({offset,hits:0,facePairs:0,regress:0,unresolved:0}));
    for (let i=0;i<depths.length;i++) {
      const d=depths[i];
      if (!influence(patch,d)) continue;
      model.apply(phaseAt(d,0));
      b.update();
      saved.set(posed);
      for (const trial of trials) {
        posed.set(saved);
        move(d,upper.matrix,trial.offset);
        a.update();
        const count=crossings(a,b).value;
        trial.facePairs+=count+crossings(a,a).value;
        if (count) {
          trial.hits++;
          if (!trace.before[i].value) trial.unresolved++;
          if (!trace.after[i].value) trial.regress++;
        }
      }
    }
    const offsetMm=selectOffset(trials);
    if (offsetMm) patches.push({...patch,offsetMm});
  }
  model.dispose();
  return patches;
}

// Limit the shared radius change by the most restrictive side and pose.
// Continuous strain estimates only seed the search. Discrete folds require
// testing actual deformations. All candidates undergo a fresh full audit.
function damp(report:Audit,current:Radii,atlas:Mesh[]) {
  const radii=structuredClone(report.radii);
  const factors=new Map<keyof Radii,number>();
  for (const trace of report.traces) {
    if (trace.kind==='bone' || trace.kind==='muscle') continue;
    const key=trace.id.replace(/M$/,'') as keyof Radii;
    for (const [i,{value:b}] of trace.after.entries()) {
      const a=trace.before[i].value, limit=limits[trace.kind];
      if (a>=limit || b<limit) continue;
      let factor=.8*(limit-a)/(b-a);
      if (trace.kind==='fold') {
        const source=atlas.find(m=>m.name===trace.id)!;
        factor=[.75,.5,.25,.125].find(amount=>{
          const mesh=source.clone();
          mesh.geometry=source.geometry.clone();
          const trial=structuredClone(current);
          for (let j=0;j<3;j++) trial[key][j]+=amount*(report.radii[key][j]-current[key][j]);
          bindTargets(report.exercise,[mesh],trial)(depths[i]);
          const s=surface(mesh);
          return crossings(s,s).value===0;
        })??0;
      }
      factors.set(key,Math.min(factors.get(key)??1,factor));
    }
  }
  for (const [key,factor] of factors) {
    for (let i=0;i<3;i++) radii[key][i]=current[key][i]+(report.radii[key][i]-current[key][i])*factor;
  }
  return radii;
}

// Changing one member of a pair can induce a new crossing with a third
// structure. Recheck the combined result, reverting only implicated regions.
export function refine(report:Audit,current:Radii,atlas:Mesh[]) {
  const radii=damp(report,current,atlas);
  let patches=propose(report,atlas,radii);
  const reverted=new Set<keyof Radii>();
  for (;;) {
    const result=measure(report.exercise,atlas,radii,patches);
    const traces=report.traces.map((trace,i)=>{
      const check=result.checks[i];
      if (trace.id!==check.id || trace.kind!==check.kind || trace.other!==check.other)
        throw Error('Inconsistent resolution check');
      return {...trace,raw:trace.after,after:check.values};
    });
    const candidate={...report,rawRadii:report.radii,radii,patches,traces,reverted:[...reverted]};
    const {newFlags}=summary(candidate);
    if (!newFlags.length) return candidate;
    const previous=reverted.size;
    for (const flag of newFlags) {
      for (const name of [flag.id,flag.other]) {
        if (!name) continue;
        const id=name.replace(/M$/,'') as keyof Radii;
        if (!Object.hasOwn(current,id)) continue;
        reverted.add(id);
        radii[id]=[...current[id]];
      }
    }
    if (previous===reverted.size) throw Error('Unresolved interaction after restoring viewer radii');
    patches=patches.filter(p=>!reverted.has(p.id.replace(/M$/,'') as keyof Radii));
  }
}

export type Refined = ReturnType<typeof refine>;

// The original 64 volume checks now inform correction decisions. Keep a
// separate grid outside all 145 design poses for the final volume check.
export const validationDepths=Array.from({length:64},(_,i)=>(8*i+3)/512);
export function validateVolume(exercise:Exercise,atlas:Mesh[],radii?:Radii,patches:Patch[]=[]) {
  const model=rig(exercise,atlas,radii,patches);
  const rest=model.parts.map(volume);
  let peak=0;
  const samples=validationDepths.map(depth=>{
    model.apply(phaseAt(depth,0));
    const errors=model.parts.map((mesh,i)=>{
      const error=Math.abs(volume(mesh)/rest[i]-1);
      peak=Math.max(peak,error);
      return [mesh.name,error];
    });
    return {depth,errors:Object.fromEntries(errors)};
  });
  model.dispose();
  return {peak,samples};
}
