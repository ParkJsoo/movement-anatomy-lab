import { penetration, type Penetration } from './penetration';
import { influence, type Patch } from './patch';
import type { Mesh } from 'three';
import { type ArmId, type Radii } from '../anatomy/fullBody/armProfiles';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { fit, initialGrid, training, volume } from './fit';
import { exercises, rig, type Exercise } from './rig';
import { crossings, strain, surface, type Surface } from './surface';

export const limits = {volume:.05, gap:3, stretch:2, collapse:.8, fold:1, bone:1, muscle:1};
export type Kind = keyof typeof limits;
export type Reading = {value:number;pen?:Penetration;pointMm?:number[];faces?:number[]};
export type Trace = {id:string;kind:Kind;other?:string;before:Reading[];after:Reading[]};
export const originalDepths = [...training,...initialGrid].sort((a,b)=>a-b);
export const midpoints = originalDepths.slice(1).map((d,i)=>(originalDepths[i]+d)/2);
export const depths = [...originalDepths,...midpoints].sort((a,b)=>a-b);

export function include(mesh:Mesh) {
  const {area,label,layer} = mesh.userData;
  return (layer==='muscle' && ['shoulder','upper-arm','elbow','forearm','chest'].includes(area))
    || (layer==='bone' && ['어깨뼈','빗장뼈','위팔뼈','노뼈','자뼈','복장뼈몸통','다섯째 손허리뼈'].includes(label));
}

export function inspector(exercise:Exercise,atlas:Mesh[],radii:Radii|undefined,patches:Patch[],
  options?:{base:Trace[];extra:Patch[]}|{grid:number[];ids:Set<string>}) {
  const subset=options && 'grid' in options ? options : undefined;
  const model = rig(exercise,atlas,radii,patches);
  const surfaces = model.meshes.map(surface);
  const parts = surfaces.filter(s=>model.parts.includes(s.mesh));
  const checks:{id:string;kind:Kind;other?:string;read:()=>Reading;values:Reading[]}[] = [];
  const unavailable:string[] = [];
  for (const part of parts) {
    const {mesh} = part, {name:id,userData:{side}} = mesh;
    const check = (kind:Kind,read:()=>Reading,other?:Surface)=>
      (!subset || subset.ids.has(id) || (other && subset.ids.has(other.mesh.name))) &&
        checks.push({id,kind,other:other?.mesh.name,read,values:[]});
    const rest = volume(mesh), local = strain(part);
    let ratios:ReturnType<typeof local>;
    check('volume',()=>({value:Math.abs(volume(mesh)/rest-1)}));
    check('stretch',()=>{ ratios=local(); return ratios.stretch; });
    check('collapse',()=>ratios.collapse);
    check('fold',()=>crossings(part,part));
    const key = id.replace(/M$/,'') as ArmId;
    for (const link of exercises[exercise].links[key]) {
      if (!link) { unavailable.push(id); continue; }
      const [label,l,b,r,c] = link;
      const guide = surfaces.find(s=>s.mesh.userData.label===label &&
        (!s.mesh.userData.side || s.mesh.userData.side===side));
      const a = part.vertices[side==='left'?l:r], p = guide?.vertices[side==='left'?b:c];
      if (!a || !p || !guide || a.distanceTo(p)>.003) throw Error('Check rest probe '+id+' '+label);
      check('gap',()=>({value:a.distanceTo(p)*1000,pointMm:a.toArray().map(x=>x*1000)}),guide);
    }
    for (const other of surfaces) {
      const {side:peer,layer} = other.mesh.userData;
      if (other===part || (peer && side!==peer)) continue;
      if (parts.includes(other) && other.mesh.name<id) continue;
      check(layer==='bone'?'bone':'muscle',()=>{
        const hit=crossings(part,other);
        return options && hit.value ? {...hit,pen:penetration(part,other)} : hit;
      },other);
    }
  }
  return {model,surfaces,checks,unavailable};
}

export function measure(exercise:Exercise,atlas:Mesh[],radii?:Radii,patches:Patch[]=[],
  options?:{base:Trace[];extra:Patch[]}|{grid:number[];ids:Set<string>}) {
  const trial=options && 'base' in options ? options : undefined;
  const subset=options && 'grid' in options ? options : undefined;
  const {model,surfaces,checks,unavailable}=inspector(exercise,atlas,radii,patches,options);
  // Reuse the exact previous readings outside the patches' support.
  // Each strain check is paired with a stretch check on the same mesh.
  for (const [index,depth] of (subset?.grid??depths).entries()) {
    const moved=trial && new Set(trial.extra.filter(p=>influence(p,depth)).map(p=>p.id));
    if (!moved || moved.size) {
      model.apply(phaseAt(depth,0));
      for (const s of surfaces) s.update();
    }
    for (const [j,check] of checks.entries()) {
      if (trial && moved && !moved.has(check.id) && !(check.other && moved.has(check.other))) {
        const t=trial.base[j];
        if (t.id!==check.id || t.other!==check.other || t.kind!==check.kind) throw Error('Invalid reference');
        check.values.push(t.after[index]);
        continue;
      }
      const reading = check.read();
      if (!Number.isFinite(reading.value)) throw Error('Non-finite '+check.id+' '+check.kind);
      check.values.push(reading);
    }
  }
  model.dispose();
  return {unavailable,checks:checks.map(({id,kind,other,values})=>({id,kind,other,values})),
    structures:Object.fromEntries(model.meshes.map(m=>[m.name,{label:m.userData.label as string,side:m.userData.side as string}]))};
}

export function audit(exercise:Exercise,atlas:Mesh[]) {
  const radii = fit(exercise,atlas);
  const before = measure(exercise,atlas);
  const after = measure(exercise,atlas,radii);
  const traces:Trace[] = before.checks.map(({id,kind,other,values},i)=>{
    const next = after.checks[i];
    if (id!==next.id || kind!==next.kind || other!==next.other) throw Error('Inconsistent comparison');
    return {id,kind,other,before:values,after:next.values};
  });
  const {unavailable,structures} = after;
  return {exercise,radii,unavailable,structures,traces};
}
export type Audit = ReturnType<typeof audit>;

export function summary(report:Audit) {
  const volumes = report.traces.filter(t=>t.kind==='volume');
  const peak = (method:'before'|'after')=>Math.max(...volumes.flatMap(t=>
    t[method].filter((_,i)=>initialGrid.includes(depths[i])).map(r=>r.value)));
  const newFlags = report.traces.flatMap(t=>t.after.flatMap((r,i)=>
    r.value>=limits[t.kind] && t.before[i].value<limits[t.kind]
      ? [{id:t.id,other:t.other,kind:t.kind,depth:depths[i],before:t.before[i].value,after:r.value}] : []));
  const counts = Object.keys(limits).map(kind=>{
    const checks = report.traces.filter(t=>t.kind===kind);
    const flagged = (method:'before'|'after')=>checks.filter(t=>t[method].some(r=>r.value>=limits[t.kind])).length;
    return {kind,checked:checks.length,before:flagged('before'),after:flagged('after')};
  });
  return {initialGridPeak:{before:peak('before'),after:peak('after')},counts,newFlags};
}
