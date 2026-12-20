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
  check(data && data.format==='arm-fit-v1' && data.exercise===exercise && data.reviewRequired===true);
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
    check([p.start,p.end,p.offsetMm].every(Number.isFinite) && p.start>=0 && p.end<=1 && p.start<=p.end);
    check(triple(p.direction) && Math.abs(Math.hypot(...p.direction)-1)<1e-6);
    check(p.offsetMm>0 && fits(p,prior));
    prior.push(p);
  }
  return rig(exercise,atlas,data.radii,prior);
}
