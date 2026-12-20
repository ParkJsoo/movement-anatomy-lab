// @vitest-environment node
import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { armIds } from '../anatomy/fullBody/armProfiles';
import { atlasMeshes } from '../anatomy/fullBody/rigChecks';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { benchRadii } from '../anatomy/fullBody/benchMuscles';
import { pullRadii } from '../anatomy/fullBody/pullMuscles';
import { depths, include, limits, summary, type Audit } from './audit';
import { fit, holdout, quadratic, training, volume } from './fit';
import { rig, targets } from './rig';
import { crossings, strain, surface } from './surface';

function triangles(points:number[],indices=[0,1,2]) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(points,3));
  geometry.setIndex(indices);
  return new Mesh(geometry);
}
const flat = [0,0,0, 1,0,0, 0,1,0];
const vertical = [.25,.25,-1, .25,.25,1, .25,2,1];

it('distinguishes transverse cuts from contact, including after rigid motion and seeks',()=>{
  const a = surface(triangles(flat)), b = surface(triangles(vertical));
  for (const hit of [crossings(a,b),crossings(b,a)]) {
    expect(hit.value).toBe(1);
    expect(hit.pointMm?.[0]).toBeCloseTo(250);
  }
  for (const offset of [1,2,0]) {
    b.mesh.matrix.makeTranslation(0,0,offset);
    b.update();
    expect(crossings(a,b).value).toBe(offset===0?1:0);
  }
  expect(crossings(a,surface(triangles(flat))).value).toBe(0);
  const s = surface(triangles([...flat,...vertical],[0,1,2,3,4,5]));
  expect(crossings(s,s).value).toBe(1);
  const adjacent = surface(triangles([...flat,...vertical],[0,1,2,0,3,4]));
  expect(crossings(adjacent,adjacent).value).toBe(0);
});

it('detects local stretching and collapse relative to rest and rejects invalid coordinates',()=>{
  const s=surface(triangles(flat)), sample=strain(s);
  s.mesh.matrix.makeScale(3,.01,1);
  s.update();
  expect(sample().stretch.value).toBeCloseTo(3);
  expect(sample().collapse.value).toBeCloseTo(.97);
  s.mesh.geometry.attributes.position.setX(1,NaN);
  expect(s.update).toThrow('Invalid vertex');
});

it('fits the runtime order on disjoint grids and reports new flags at the same pose',()=>{
  expect(quadratic(training.map(d=>.2+d*d))).toEqual([.2,1.2,.45]);
  expect(new Set(depths).size).toBe(73);
  const report:Audit = {exercise:'pull-up',radii:pullRadii,unavailable:[],structures:{},traces:[
    {kind:'volume',id:'a',before:depths.map(()=>({value:0})),
      after:depths.map(d=>({value:d===0?.1:.01}))},
    {kind:'bone',id:'a',other:'b',before:depths.map(d=>({value:+(d===0)})),
      after:depths.map(d=>({value:+(d===1)}))},
  ]};
  expect(summary(report).holdoutPeak.after).toBe(.01);
  expect(summary(report).newFlags.map(t=>t.depth)).toEqual([0,1]);
});

it.each(['pull-up','bench-press'] as const)('%s fits both sides independently of the saved profiles',async exercise=>{
  const atlas = (await atlasMeshes()).filter(include);
  const pairs = targets(atlas);
  expect(pairs).toHaveLength(21);
  const first=pairs[0].pair[0];
  expect(()=>targets(atlas.filter(m=>m!==first))).toThrow('Check atlas pair');
  expect(()=>targets([...atlas,first])).toThrow('Check atlas pair');
  const current=exercise==='pull-up'?pullRadii:benchRadii;
  const snapshot=JSON.stringify(current);
  const radii=fit(exercise,atlas);
  expect(Object.keys(radii)).toEqual(armIds);
  expect(Object.values(radii).flat()).toHaveLength(63);
  expect(JSON.stringify(current)).toBe(snapshot);
  const base=new Map(pairs.flatMap(p=>p.pair).map(m=>[m.name,volume(m)]));
  const original=rig(exercise,atlas), same=rig(exercise,atlas,current), candidate=rig(exercise,atlas,radii);
  for (const phase of [0,.25,.5,.75,1]) {
    original.apply(phase);
    same.apply(phase);
    for (const [i,m] of same.parts.entries()) {
      expect(Buffer.from(m.geometry.attributes.position.array.buffer).equals(
        Buffer.from(original.parts[i].geometry.attributes.position.array.buffer))).toBe(true);
    }
  }
  let peak=0;
  for (const d of holdout) {
    candidate.apply(phaseAt(d,0));
    for (const mesh of candidate.parts) peak=Math.max(peak,Math.abs(volume(mesh)/base.get(mesh.name)!-1));
  }
  expect(peak).toBeLessThan(limits.volume);
  expect(peak).toBeCloseTo(exercise==='pull-up'?.03167:.02541,4);
  const sample=()=>{
    const mesh=candidate.parts[0];
    return new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,100);
  };
  candidate.apply(.25);
  const mid=sample();
  candidate.apply(.5);
  candidate.apply(.75);
  expect(sample().distanceTo(mid)).toBeLessThan(1e-6);
  for (const m of [original,same,candidate]) m.dispose();
},20000);
