import { MathUtils, Vector3, type Matrix4, type Mesh } from 'three';
import type { ArmId } from '../anatomy/fullBody/armProfiles';
import { probes, hangingTriceps } from './links';

export type Patch = {
  id:string; other:string; face:number; vertex?:number; narrow?:boolean; crest?:boolean; compact?:boolean;
  start:number; end:number;
  direction:number[]; offsetMm:number; radiusMm?:number; sweep?:true|'short';
};

// A single rest-space neighbourhood follows the moving arm. Ease in/out
// outside the flagged interval so scrubbing never switches meshes or faces.
// At the two turning points the cosine cycle already slows down.
// A shorter depth range there still gives a gradual transition in time.
export const shapeReach=(depth:number)=>depth===0||depth===1?.02:.05;
export const reach=(p:Patch)=>p.sweep?(p.sweep==='short'?.004:.025):p.radiusMm!==undefined?shapeReach(p.start):p.crest?.05:p.narrow?.075:.16;

export function influence(patch:Patch,depth:number) {
  const distance=Math.max(patch.start-depth,depth-patch.end,0);
  return 1-MathUtils.smoothstep(distance,patch.crest?0:patch.narrow?.012:.035,reach(patch));
}

export function bindPatch(mesh:Mesh,patch:Patch,rest=mesh.geometry) {
  const {geometry,name,userData:{side}}=mesh;
  const key=name.replace(/M$/,'') as ArmId;
  const positions=geometry.getAttribute('position');
  const point=(i:number)=>new Vector3().fromBufferAttribute(rest.getAttribute('position'),i);
  const center=new Vector3();
  if (patch.vertex!==undefined) center.copy(point(patch.vertex));
  else {
    for (let i=0;i<3;i++) center.add(point(geometry.index!.getX(3*patch.face+i)));
    center.divideScalar(3);
  }
  const links=[...probes[key]];
  if (key==='FJ1479') links.push(hangingTriceps);
  const pins=links.flatMap(p=>p?[point(side==='left'?p[1]:p[3])]:[]);
  const weights:{i:number;w:number}[]=[];
  for (let i=0;i<positions.count;i++) {
    const p=point(i);
    const distance=p.distanceTo(center);
    const w=patch.radiusMm===undefined
      ?1-MathUtils.smoothstep(distance,.003,patch.compact?.005:patch.narrow?.009:.016)
      :1-MathUtils.smoothstep(distance,0,patch.radiusMm*.001);
    if (!w) continue;
    const lock=Math.min(...pins.map(v=>p.distanceTo(v)));
    if (lock>.002) weights.push({i,w:w*MathUtils.smoothstep(lock,.002,.007)});
  }
  const delta=new Vector3();
  return (depth:number,upper:Matrix4,offset=patch.offsetMm)=>{
    const amount=influence(patch,depth)*offset;
    if (!amount) return;
    delta.fromArray(patch.direction).transformDirection(upper).multiplyScalar(amount*.001);
    for (const {i,w} of weights) {
      positions.setXYZ(i,positions.getX(i)+delta.x*w,positions.getY(i)+delta.y*w,positions.getZ(i)+delta.z*w);
    }
    positions.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  };
}

// Charge the full amount even for a partially overlapping taper. An
// adjustment at the opposite end of the motion may have disjoint support.
export function fits(p:Patch,previous:Patch[]) {
  const used=previous.filter(q=>q.id===p.id &&
    Math.max(q.start-p.end,p.start-q.end)<reach(p)+reach(q));
  return used.reduce((s,q)=>s+q.offsetMm,p.offsetMm)<=2;
}
