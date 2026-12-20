// @vitest-environment node
import { chooseCompanion } from './group';
import { fineGrid, improves, intervals, neighbourGrid, samplePair } from './sequence';
import { penetration } from './penetration';
import { pairMoves, regression } from './balance';
import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { armIds } from '../anatomy/fullBody/armProfiles';
import { atlasMeshes } from '../anatomy/fullBody/rigChecks';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { benchRadii } from '../anatomy/fullBody/benchMuscles';
import { pullRadii } from '../anatomy/fullBody/pullMuscles';
import { depths, include, limits, measure, summary, type Trace, type Audit } from './audit';
import { fit, initialGrid, quadratic, training, volume } from './fit';
import { batchOptions, bindTargets, exercises, rig, selectExercises, targets } from './rig';
import { propose, selectOffset, validationDepths } from './resolve';
import { bindPatch, fits, influence } from './patch';
import { hangingTriceps, probes } from './links';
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
  expect(new Set(depths).size).toBe(145);
  expect(new Set([...depths,...validationDepths]).size).toBe(209);
  expect(fineGrid).toHaveLength(513);
  expect(depths.every(d=>fineGrid.includes(d))).toBe(true);
  expect(new Set([...fineGrid,...neighbourGrid,...validationDepths]).size).toBe(641);
  const report:Audit = {exercise:'pull-up',radii:pullRadii,unavailable:[],structures:{},traces:[
    {kind:'volume',id:'a',before:depths.map(()=>({value:0})),
      after:depths.map(d=>({value:d===0?.1:.01}))},
    {kind:'bone',id:'a',other:'b',before:depths.map(d=>({value:+(d===0)})),
      after:depths.map(d=>({value:+(d===1)}))},
  ]};
  expect(summary(report).initialGridPeak.after).toBe(.01);
  expect(summary(report).newFlags.map(t=>t.depth)).toEqual([0,1]);
});

it('writes review HTML only on explicit request and keeps the exercise list intact',()=>{
  expect(batchOptions([])).toEqual({selected:['pull-up','bench-press'],reviewHtml:false});
  expect(batchOptions(['bench-press'])).toEqual({selected:['bench-press'],reviewHtml:false});
  expect(batchOptions(['--review-html','pull-up','pull-up'])).toEqual({selected:['pull-up'],reviewHtml:true});
  expect(batchOptions(['--review-html']).selected).toEqual(selectExercises([]));
  expect(()=>batchOptions(['--review-html','--unexpected'])).toThrow();
});

it('validates registered exercises before running a batch',()=>{
  expect(selectExercises([])).toEqual(['pull-up','bench-press']);
  expect(selectExercises(['scapular-pull-up','pull-up','scapular-pull-up'])).toEqual(['scapular-pull-up','pull-up']);
  for (const key of ['constructor','__proto__','../pull-up','other']) expect(()=>selectExercises(['pull-up',key])).toThrow();
  expect(exercises['scapular-pull-up'].links.FJ1479[0]).toBe(hangingTriceps);
  expect(exercises['bench-press'].links).toBe(probes);
});

it.each(['pull-up','bench-press','scapular-pull-up'] as const)('%s fits both sides independently of the saved profiles',async exercise=>{
  const atlas = (await atlasMeshes()).filter(include);
  const pairs = targets(atlas);
  expect(pairs).toHaveLength(21);
  const first=pairs[0].pair[0];
  expect(()=>targets(atlas.filter(m=>m!==first))).toThrow('Check atlas pair');
  expect(()=>targets([...atlas,first])).toThrow('Check atlas pair');
  const current=exercises[exercise].current;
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
  for (const d of initialGrid) {
    candidate.apply(phaseAt(d,0));
    for (const mesh of candidate.parts) peak=Math.max(peak,Math.abs(volume(mesh)/base.get(mesh.name)!-1));
  }
  expect(peak).toBeLessThan(limits.volume);
  if (exercise!=='scapular-pull-up') expect(peak).toBeCloseTo(exercise==='pull-up'?.03167:.02643,4);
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

it('rejects tradeoffs that create a new pose or worsen combined face counts',()=>{
  const base={offset:0,hits:12,facePairs:35,regress:0,unresolved:1};
  const small={...base,offset:.5,hits:9,facePairs:28,unresolved:0};
  const failed=[base,{...small,hits:1,facePairs:36},{...small,hits:2,regress:1},{...small,hits:3,unresolved:1}];
  expect(selectOffset(failed)).toBe(0);
  expect(selectOffset([...failed,{...small,offset:2},small])).toBe(.5);
});

it('solves the lateral triceps crossing without moving pins or accumulating displacement',async()=>{
  const exercise='pull-up', id='FJ1477', other='FJ1486';
  const atlas=(await atlasMeshes()).filter(include);
  const radii=fit(exercise,atlas);
  function scan(profile:typeof radii) {
    const pair=[id,other].map(name=>{
      const m=atlas.find(m=>m.name===name)!;
      const copy=m.clone();
      copy.geometry=m.geometry.clone();
      return copy;
    });
    const [muscle,peer]=pair.map(surface);
    const apply=bindTargets(exercise,pair,profile);
    return depths.map(d=>{
      apply(d);
      muscle.update();
      peer.update();
      return crossings(muscle,peer);
    });
  }
  const before=scan(pullRadii), after=scan(radii);
  expect(before.filter(v=>v.value)).toHaveLength(12);
  expect(after.filter(v=>v.value)).toHaveLength(13);
  const report:Audit={exercise,radii,unavailable:[],structures:{},traces:[{id,other,kind:'muscle',before,after}]};
  const patches=propose(report,atlas,radii);
  expect(patches).toHaveLength(1);
  const [patch]=patches;
  expect(influence(patch,patch.start)).toBe(1);
  expect(influence(patch,patch.end+.16)).toBe(0);
  const corrected=rig(exercise,atlas,radii,patches);
  const reference=rig(exercise,atlas,radii);
  const a=surface(corrected.parts.find(m=>m.name===id)!);
  const b=surface(corrected.parts.find(m=>m.name===other)!);
  const base=reference.parts.find(m=>m.name===id)!;
  for (const d of depths) {
    if (!influence(patch,d)) continue;
    corrected.apply(phaseAt(d,0));
    a.update();
    b.update();
    expect(crossings(a,b).value).toBe(0);
  }
  const position=()=>a.mesh.geometry.attributes.position.array.slice();
  const phase=phaseAt(patch.start,0);
  reference.apply(phase);
  corrected.apply(phase);
  const first=position();
  corrected.apply(.5);
  corrected.apply(1);
  corrected.apply(phase);
  expect(position()).toEqual(first);
  const pin=probes[id][0][3];
  const rest=atlas.find(m=>m.name===id)!;
  const face=Math.floor(rest.geometry.index!.array.indexOf(pin)/3);
  const move=bindPatch(base,{...patch,face},rest.geometry);
  const vertex=()=>new Vector3().fromBufferAttribute(base.geometry.attributes.position,pin);
  const initial=vertex();
  move(patch.start,base.matrix);
  expect(vertex()).toEqual(initial);
  corrected.dispose();
  reference.dispose();
},20000);

it('measures the inside vertex in both orders, including a ray through a face diagonal',()=>{
  const box=surface(triangles([
    -1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1,
    -1,-1,1, 1,-1,1, 1,1,1, -1,1,1,
  ],[0,1,2,0,2,3,4,5,6,4,6,7,0,1,5,0,5,4,2,3,7,2,7,6,0,3,7,0,7,4,1,2,6,1,6,5]));
  const sample=surface(triangles([.75,0,0, 2,0,1, 2,1,0]));
  expect(penetration(sample,box)).toMatchObject({
    mm:250,reverse:false,vertex:0,insideMm:[750,0,0],nearestMm:[1000,0,0],
  });
  expect(penetration(box,sample)).toMatchObject({mm:250,reverse:true});
  for (const d of [.25,.5,0]) {
    sample.mesh.matrix.makeTranslation(d,0,0);
    sample.update();
    expect(penetration(sample,box)?.mm).toBe(d===0?250:undefined);
  }
});

it('guards neighbouring pairs at each pose and across the full movement',()=>{
  const hit=(mm:number,value=3)=>({value,pen:{mm,reverse:false,vertex:0,face:0,insideMm:[],nearestMm:[]}});
  const t:Trace={kind:'muscle',id:'a',other:'b',after:[hit(2),hit(1)],before:[]};
  expect(regression(t,[hit(1),hit(1)])).toBeUndefined();
  expect(regression(t,[hit(1),hit(1.2)])).toBe('deeper');
  expect(regression(t,[hit(2.03),hit(1)])).toBe('sum');
  expect(regression(t,[{value:1},hit(1)])).toBe('unsampled');
  expect(regression(t,[hit(1,4),hit(1)])).toBe('faces');
  expect(regression({...t,kind:'fold'},[hit(1,4),hit(1)])).toBe('fold');
  expect(regression({...t,after:[{value:0},hit(1)]},[hit(.1,1),{value:0}])).toBe('flag');
});

it('moves two neighbouring surfaces apart at a measured crossing and restores rest on seek',async()=>{
  const atlas=(await atlasMeshes()).filter(include);
  const model=rig('bench-press',atlas,benchRadii);
  // Sample away from the pinned attachment neighbourhoods of both surfaces.
  const id='FJ1447',other='FJ1468';
  const [a,b]=[id,other].map(name=>surface(model.parts.find(m=>m.name===name)!));
  model.apply(0);
  a.update(); b.update();
  const pen=penetration(a,b)!;
  expect(pen.mm).toBeGreaterThan(6);
  const patches=pairMoves(model,id,other,pen,0,new Map([[id,1],[other,1]]));
  expect(patches).toHaveLength(2);
  expect(pairMoves(model,id,other,pen,0,new Map([[id,1]]))).toMatchObject([{id,offsetMm:1}]);
  expect(pairMoves(model,id,other,pen,0,new Map([[id,-.1]]))).toEqual([]);
  expect(pairMoves(model,id,other,pen,0,new Map([[id,0],[other,.25]]))).toMatchObject([{id:other,offsetMm:.25}]);
  const pair=rig('bench-press',atlas,benchRadii,patches);
  const surfaces=[a,b].map(s=>surface(pair.parts.find(m=>m.name===s.mesh.name)!));
  for (const phase of [0,.5,1]) {
    pair.apply(phase);
    model.apply(phase);
    for (const [j,s] of surfaces.entries()) {
      s.update();
      const reference=[a,b][j];
      reference.update();
      const max=Math.max(...s.vertices.map((v,i)=>v.distanceTo(reference.vertices[i])));
      if (phase===.5) expect(max).toBe(0);
      else {
        expect(max).toBeGreaterThan(.0005);
        expect(max).toBeLessThan(.001001);
      }
    }
    if (phase!==.5) expect(penetration(surfaces[0],surfaces[1])!.mm).toBeLessThan(pen.mm-.5);
  }
  model.dispose();
  pair.dispose();
});

it('groups neighbouring peaks across changing exit faces while keeping endpoints separate',()=>{
  const sample=(mm:number,face=1)=>({value:2,pen:{mm,reverse:false,vertex:0,face,insideMm:[],nearestMm:[]}});
  const rs=depths.map(()=>sample(1));
  rs[0]=sample(8.75);
  rs[110]=sample(8.9);
  rs[111]=sample(9);
  rs[113]=sample(9.2,3);
  expect(intervals(rs)).toEqual([
    {start:depths[110],end:depths[113],seeds:[113,111]},
    {start:0,end:0,seeds:[0]},
  ]);
  expect(intervals(depths.map(()=>({value:0})))).toEqual([]);
  const t:Trace={id:'a',other:'b',kind:'muscle',before:[],after:rs};
  const trial=rs.slice();
  trial[113]=sample(8);
  expect(improves(t,trial)).toBe(true);
  trial[113]=sample(9.19);
  expect(improves(t,trial)).toBe(false);
  trial[113]=sample(8);
  trial[111]={...trial[111],value:4};
  expect(improves(t,trial)).toBe(false);
});

it('rechecks a crossing between audit poses and matches the complete pull-up rig',async()=>{
  const atlas=(await atlasMeshes()).filter(include);
  const exercise='pull-up',id='FJ1467',other='FJ1468';
  const t:Trace={id,other,kind:'muscle',before:[],after:[]};
  const model=rig(exercise,atlas,pullRadii);
  const [a,b]=[id,other].map(name=>surface(model.parts.find(m=>m.name===name)!));
  model.apply(0);
  a.update();
  b.update();
  const pen=penetration(a,b)!;
  const [inner]=pairMoves(model,id,other,pen,0,new Map([[id,.125],[other,.125]]));
  const samples=samplePair({exercise,radii:pullRadii},atlas,t,[inner]);
  const full=rig(exercise,atlas,pullRadii,[inner]);
  const [x,y]=[id,other].map(name=>surface(full.parts.find(m=>m.name===name)!));
  for (const i of [512,1,0,300,1]) {
    full.apply(phaseAt(fineGrid[i],0));
    x.update();
    y.update();
    expect(samples[i].value).toBe(crossings(x,y).value);
    expect(samples[i].pen?.mm).toBeCloseTo(penetration(x,y)!.mm,5);
  }
  expect(depths.includes(fineGrid[1])).toBe(false);
  model.dispose();
  full.dispose();
},20000);

it('checks both sides of an edited mesh in off-grid neighbour checks',async()=>{
  const atlas=(await atlasMeshes()).filter(include);
  const id='FJ1468';
  const grid=neighbourGrid.slice(0,3);
  const {checks}=measure('pull-up',atlas,pullRadii,[],{grid,ids:new Set([id])});
  expect(checks.every(c=>(c.id===id||c.other===id)&&c.values.length===3)).toBe(true);
  expect(checks.some(c=>c.id===id&&c.other==='FJ1478'&&c.kind==='muscle')).toBe(true);
  expect(checks.some(c=>c.other===id&&c.id==='FJ1464'&&c.kind==='muscle')).toBe(true);
  expect(checks.find(c=>c.other===id&&c.id==='FJ1467')?.values[0].pen?.mm).toBeGreaterThan(8);
},20000);

it('reports all crossing faces in argument order after swapping hierarchy branches',()=>{
  const shifted=flat.map((v,i)=>i%3===2?v+.25:v);
  const far=flat.map((v,i)=>i%3===0?v+10:v);
  const a=surface(triangles([...far,...shifted,...flat],[0,1,2,3,4,5,6,7,8]));
  const b=surface(triangles(vertical));
  const forward:string[]=[],reverse:string[]=[];
  expect(crossings(a,b,(x,y)=>forward.push(x+'-'+y)).value).toBe(2);
  crossings(b,a,(x,y)=>reverse.push(y+'-'+x));
  expect(forward.sort()).toEqual(['1-0','2-0']);
  expect(reverse.sort()).toEqual(forward);
});

it('charges overlapping tapers against the same surface budget even between audit poses',()=>{
  const p={id:'a',other:'b',face:0,narrow:true,crest:true,start:0,end:0,direction:[1,0,0],offsetMm:.25};
  expect(influence(p,0)).toBe(1);
  expect(influence(p,.025)).toBeCloseTo(.5);
  expect(influence(p,.05)).toBe(0);
  const prior={...p,crest:false,start:.12499,end:.25,offsetMm:2};
  expect(fits(p,[prior])).toBe(false);
  expect(fits(p,[{...prior,offsetMm:1.75}])).toBe(true);
  expect(fits(p,[{...prior,id:'b'}])).toBe(true);
  expect(fits(p,[{...prior,start:.13}])).toBe(true);
  expect(fits(p,[{...prior,narrow:false,start:.13}])).toBe(false);
});

it('refuses to hide off-grid crossings in the total and prefers the least disruptive tie',()=>{
  const patch={id:'c',other:'a',face:0,start:0,end:0,direction:[1,0,0],offsetMm:.5};
  const base=[72,72,72,72].map(value=>({value}));
  const indices=[[0],[1,2,3],[1,3]];
  const hidden={patch,counts:[74,72,62,72]};
  const audit={patch,counts:[70,74,62,72]};
  expect(chooseCompanion([hidden,audit],base,indices)).toBeUndefined();
  const mixed={patch,counts:[72,70,74,70]};
  const quiet={patch:{...patch,vertex:1},counts:[72,72,72,72]};
  expect(chooseCompanion([mixed,quiet],base,indices)).toBe(quiet.patch);
  const tiny={...mixed,patch:{...patch,offsetMm:.125}};
  expect(chooseCompanion([quiet,tiny],base,indices)).toBe(tiny.patch);
});
