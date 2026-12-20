import type { Mesh } from 'three';
import { armIds, type Radii } from '../anatomy/fullBody/armProfiles';
import { bindTargets, targets, type Exercise } from './rig';

export const training = Array.from({length:9},(_,i)=>i/8);
export const initialGrid = Array.from({length:64},(_,i)=>(2*i+1)/128);

// Absolute signed tetrahedral sum, using the same surface convention as rigChecks.
export function volume(m:Mesh) {
  const p = m.geometry.attributes.position.array, t = m.geometry.index!.array;
  let v = 0;
  for (let i=0;i<t.length;i+=3) {
    const a=t[i]*3, b=t[i+1]*3, c=t[i+2]*3;
    v+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);
  }
  if (!Number.isFinite(v) || !v) throw Error('Invalid volume '+m.name);
  return Math.abs(v)/6;
}

export function quadratic(y:number[]):[number,number,number] {
  if (y.length!==training.length || !y.every(Number.isFinite)) throw Error('Invalid fit samples');
  // Orthogonal basis 1, x, x² - mean(x²) on the symmetric grid.
  const x = training.map(d=>2*d-1);
  const dot = (a:number[],b:number[])=>a.reduce((sum,v,i)=>sum+v*b[i],0);
  const mean = dot(x,x)/x.length, z = x.map(t=>t*t-mean);
  const avg = y.reduce((s,v)=>s+v)/y.length;
  const l = dot(x,y)/dot(x,x), q = dot(z,y)/dot(z,z);
  const at = (t:number)=>Math.round((avg+l*t+q*(t*t-mean))*1e4)/1e4;
  return [at(-1),at(1),at(0)];
}

export function fit(exercise:Exercise,atlas:Mesh[]) {
  const pairs = targets(atlas).map(({id,pair})=>({id,samples:[] as number[],parts:pair.map(m=>{
    const mesh = m.clone();
    mesh.geometry = m.geometry.clone();
    const p = mesh.geometry.attributes.position.array;
    return {mesh,p,base:volume(m),start:p.slice(),delta:p.slice()};
  })}));
  const parts = pairs.flatMap(pair=>pair.parts);
  const constant = (r:number)=>Object.fromEntries(armIds.map(id=>[id,[r,r,r]])) as Radii;
  const bind = (r:number)=>bindTargets(exercise,parts.map(p=>p.mesh),constant(r));
  // Cross-section offset is linear in radius at a fixed pose. Both bindings
  // capture rest before either one runs. Never mutate the viewer profiles.
  const zero = bind(0), half = bind(.5);
  for (const d of training) {
    zero(d);
    for (const {start,p} of parts) start.set(p);
    half(d);
    for (const {delta,p,start} of parts)
      for (let i=0;i<p.length;i++) delta[i]=2*(p[i]-start[i]);
    for (const {id,parts,samples} of pairs) {
      const error = (r:number)=>{
        let sum = 0;
        for (const {mesh,p,start,delta,base} of parts) {
          for (let i=0;i<p.length;i++) p[i]=start[i]+r*delta[i];
          sum+=volume(mesh)/base-1;
        }
        return sum/2;
      };
      let lo=-.65, hi=.9;
      if (error(lo)>0 || error(hi)<0) throw Error('Cannot bracket '+exercise+' '+id+' at '+d);
      for (let i=0;i<16;i++) {
        const mid = (lo+hi)/2;
        if (error(mid)>0) hi=mid;
        else lo=mid;
      }
      samples.push((lo+hi)/2);
    }
  }
  const result = constant(0);
  for (const {id,samples} of pairs) result[id]=quadratic(samples);
  return result;
}
