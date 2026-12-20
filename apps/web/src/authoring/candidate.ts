import type { Mesh } from 'three';
import { armIds } from '../anatomy/fullBody/armProfiles';
import { limits } from './audit';
import type { delivery } from './delivery';
import { fits, type Patch } from './patch';
import { rig, targets, type Exercise } from './rig';

export type Candidate=NonNullable<ReturnType<typeof delivery>['candidate']>;

function check(valid:unknown):asserts valid {
  if (!valid) throw Error('Invalid or incompatible arm-fit candidate');
}

function triple(v:unknown):v is number[] {
  return Array.isArray(v) && v.length===3 && v.every(Number.isFinite);
}

// For local review only. The caller supplies the expected exercise and
// digests of the checked GLBs, independently of the candidate file.
export function candidateRig(exercise:Exercise,atlas:Mesh[],models:Record<string,string>,json:string) {
  const data:Candidate=JSON.parse(json);
  check(data && (['arm-fit-v1','arm-fit-v2','arm-fit-v3'].includes(data.format)) && data.exercise===exercise && data.reviewRequired===true);
  check(data.offsetUnit==='mm' && JSON.stringify(data.order)==='["start","end","middle"]');
  check(Number.isFinite(data.validationPeak) && data.validationPeak>=0 && data.validationPeak<limits.volume);
  for (const key of ['anatomy/body.glb','anatomy/body-extra.glb']) {
    check(/^[0-9a-f]{64}$/.test(models[key]) && data.models?.[key]===models[key]);
  }
  check(data.radii && Object.keys(data.radii).length===armIds.length);
  for (const id of armIds) {
    const values=data.radii[id];
    check(triple(values) && values.every(v=>Math.abs(v)<=1));
  }
  const meshes=new Map(targets(atlas).flatMap(t=>t.pair).map(m=>[m.name,m]));
  check(Array.isArray(data.patches));
  const prior:Patch[]=[];
  const guides=atlas.filter(m=>m.userData.layer==='bone' && m.userData.label==='위팔뼈');
  for (const p of data.patches) {
    check(p && typeof p.id==='string' && typeof p.other==='string');
    const mesh=meshes.get(p.id);
    check(mesh && mesh.geometry.index);
    if (guides.filter(m=>m.userData.side===mesh.userData.side).length!==1)
      throw Error('Expected one upper arm guide for '+p.id);
    check(Number.isInteger(p.face) && p.face>=0 && p.face*3<mesh.geometry.index.count);
    const vertex=p.vertex;
    check(vertex===undefined || (Number.isInteger(vertex) && vertex>=0 && vertex<mesh.geometry.attributes.position.count));
    check([p.narrow,p.compact,p.crest].every(v=>v===undefined || typeof v==='boolean'));
    check(p.sweep===undefined || p.sweep===true || p.sweep==='short');
    if (p.sweep) {
      check(data.format==='arm-fit-v3' && p.radiusMm===2 && vertex!==undefined && p.crest && p.offsetMm<=.5);
      if (p.sweep==='short') check(p.end-p.start<=.01 && p.offsetMm<=.125);
      const peer=atlas.find(m=>m.name===p.other);
      check(peer && peer!==mesh && peer.userData.layer==='muscle' && peer.userData.side===mesh.userData.side);
    } else if (p.radiusMm!==undefined) {
      check(data.format!=='arm-fit-v1' && (p.radiusMm===3 || p.radiusMm===6));
      check(vertex!==undefined && p.crest && p.start===p.end && p.offsetMm<=.5);
    }
    check([p.start,p.end,p.offsetMm].every(Number.isFinite) && p.start>=0 && p.end<=1 && p.start<=p.end);
    check(triple(p.direction) && Math.abs(Math.hypot(...p.direction)-1)<1e-6);
    check(p.offsetMm>0 && fits(p,prior));
    prior.push(p);
  }
  const swept=prior.filter(p=>p.sweep);
  check((data.format==='arm-fit-v3')===(swept.length>0));
  const original=prior.slice(0,prior.length-swept.length);
  check(original.every(p=>!p.sweep));
  const shaped=original.filter(p=>p.radiusMm!==undefined);
  check(data.format!=='arm-fit-v2' || shaped.length>0);
  // Only whole groups can be replayed. The shared surface comes first.
  check(shaped.length%3===0 && original.slice(original.length-shaped.length).every(p=>p.radiusMm!==undefined));
  const sides=new Set<string>();
  for (let i=0;i<shaped.length;i+=3) {
    const group=shaped.slice(i,i+3),[hub,a,b]=group;
    const side=meshes.get(hub.id)!.userData.side;
    check(!sides.has(side) && new Set(group.map(p=>p.id)).size===3);
    check(group.every(p=>p.start===hub.start && meshes.get(p.id)!.userData.side===side));
    check(a.other===hub.id && b.other===hub.id && (hub.other===a.id || hub.other===b.id));
    sides.add(side);
  }
  return rig(exercise,atlas,data.radii,prior);
}
