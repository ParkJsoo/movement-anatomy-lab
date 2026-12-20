// @vitest-environment node
import { expect, it } from 'vitest';
import { atlasMeshes } from '../anatomy/fullBody/rigChecks';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { depths, include, limits, summary, type Reading } from './audit';
import { maximum } from './maximum';
import { finish, peakWindows } from './sweep';
import { candidateRig } from './candidate';
import { delivery, queueFor } from './delivery';
import { influence, type Patch } from './patch';
import { polish } from './polish';
import { bisect, relieve, unsafe } from './residual';
import { clusters, conflict, foldTransitions, merit, reshape, shapeGrid } from './shape';
import { validationDepths } from './resolve';
import { exercises, rig } from './rig';

const primary:Patch={id:'FJ1468',other:'FJ1467',face:0,vertex:241,start:0,end:0,
  direction:[1,0,0],offsetMm:.25,narrow:true,crest:true};
const companion={...primary,id:'FJ1478',other:primary.id,crest:false,compact:true,offsetMm:.5};
const extra=[primary,companion];
const grid=[0,.02,.03,.04];
const indices=[[0],[1,2,3],[1,3]];
const scan=(...values:number[])=>[{id:primary.id,other:companion.id,kind:'muscle' as const,
  values:values.map(value=>({value}))}];

it('retunes a companion until the local increases clear, keeping the primary and inputs intact',()=>{
  const base=scan(10,10,10,10),initial=scan(10,12,12,4);
  const result=polish(base,initial,grid,indices,[],extra,patches=>{
    expect(patches[0]).toBe(primary);
    return patches[1].offsetMm<1?scan(10,12,9,4):scan(10,10,9,4);
  });
  expect(result.history.rounds.map(s=>[s.before,s.after])).toEqual([[2,1],[1,0]]);
  expect(result.history.stop).toBe('clear');
  expect(result.patches[1].offsetMm).toBe(1);
  expect(companion.offsetMm).toBe(.5);
  expect(initial[0].values[1].value).toBe(12);
});

it('rejects shifting a crossing or creating an off-grid regression and stops when no trial improves',()=>{
  const base=scan(10,10,10,10),initial=scan(10,12,12,4);
  let calls=0;
  const result=polish(base,initial,grid,indices,[],extra,()=>{
    calls++;
    return calls===1?scan(10,4,4,11):scan(11,4,4,4);
  });
  expect(calls).toBe(6);
  expect(result.history.stop).toBe('no-improvement');
  expect(result.history.pending.map(p=>p.depth)).toEqual([.02,.03]);
  expect(result.history.rejected.map(t=>t.reason)).toContain('faces');
  expect(result.current).toBe(initial);
  expect(result.patches).toBe(extra);
  const fail=():never=>{throw Error('should not run');};
  expect(polish(base,initial,grid,indices,[{...companion,offsetMm:1.5}],extra,fail).current).toBe(initial);
  expect(polish(base,base,grid,indices,[],extra,fail).history.rounds).toEqual([]);
});

const models={'anatomy/body.glb':'a'.repeat(64),'anatomy/body-extra.glb':'b'.repeat(64)};
const radii=exercises['pull-up'].current;
const volumes=Object.fromEntries(Object.keys(radii).flatMap(id=>[[id,0],[id+'M',0]]));
const validation={peak:.02,samples:validationDepths.map(depth=>({depth,errors:volumes}))};
const hit=(mm:number):Reading=>({value:3,pen:{mm,reverse:false,face:0,vertex:1,insideMm:[],nearestMm:[]}});
const makeReport=()=>{
  const before=depths.map(()=>({value:0}));
  const after=depths.map((_,i)=>i===8?hit(3):i===1?hit(7):{value:0});
  const shared={before,prior:undefined,after:before,raw:before,local:before,balanced:before};
  const report:Parameters<typeof delivery>[0]={
    exercise:'pull-up',radii,rawRadii:radii,patches:extra,localPatches:[],balancedPatches:[],intervalPatches:[],
    structures:{a:{side:'left',label:'A'},b:{side:'left',label:'B'},c:{side:'left',label:'C'}},
    traces:[{...shared,id:'a',kind:'volume'},{...shared,id:'b',kind:'volume'},
      {...shared,id:'a',kind:'muscle',other:'c',before:after,after}],
    pairs:[],reverted:[],rejected:[],unavailable:['b'],steps:[],stops:[],groups:[],skipped:[],
    curves:[],fineGrid:[],neighbourGrid:[],residual:[],shapes:[],skippedShapes:[],sweeps:[],
    maxima:{standard:{before:undefined,after:undefined},fine:{before:undefined,after:undefined,pairs:0}},
  };
  return report;
};

it('prioritizes new issues, records the exact peak and distinguishes unmeasured probes',()=>{
  const report=makeReport();
  const existing=report.traces[2];
  expect(queueFor(report)).toMatchObject([{reason:'outside',index:1,depth:depths[1],poses:2,newPoses:0}]);
  report.traces.push({...existing,other:'b',before:existing.before.map((v,i)=>i===8?{value:0}:v)});
  const {queue,candidate}=delivery(report,models,summary(report),validation);
  expect(queue.issues[0]).toMatchObject({reason:'new',index:8,newPoses:1});
  expect(queue.missing).toEqual([{id:'b',side:'left',label:'B'}]);
  expect(queue.blocked).toEqual(['new']);
  expect(candidate).toBeUndefined();
});

it('withholds a candidate on incomplete validation, a volume failure or a pending local increase',()=>{
  const r=makeReport();
  for (const v of [{...validation,samples:[]},{...validation,peak:limits.volume}])
    expect(delivery(r,models,summary(r),v).candidate).toBeUndefined();
  const initial=scan(10,12,12,4);
  const {history}=polish(scan(10,10,10,10),initial,grid,indices,[],extra,()=>initial);
  r.groups.push({id:'a',other:'b',contacts:[],extra,beforeMm:6,afterMm:5,history});
  const result=delivery(r,models,summary(r),validation);
  expect(result.queue.blocked).toEqual(['pose']);
  expect(result.candidate).toBeUndefined();
});

it('reopens only compatible review candidates and reproduces the edited meshes after seeks',async()=>{
  const r=makeReport(),atlas=(await atlasMeshes()).filter(include);
  const {candidate}=delivery(r,models,summary(r),validation);
  expect(candidate?.reviewRequired).toBe(true);
  const open=(data:unknown)=>candidateRig('pull-up',atlas,models,JSON.stringify(data));
  for (const change of [{exercise:'bench-press'},{models:{}},{offsetUnit:'cm'},{order:['end','start','middle']},
    {format:'unknown'},{radii:{}},{patches:[{...primary,vertex:1e8}]},{patches:[{...primary,offsetMm:3}]},
    {patches:[{...primary,direction:[0,0,0]}]},{patches:[{...primary,start:.7,end:.4}]}])
    expect(()=>open({...candidate,...change})).toThrow();
  const guide=atlas.find(m=>m.userData.label==='위팔뼈' && m.userData.side==='right')!;
  for (const partial of [atlas.filter(m=>m!==guide),[...atlas,guide]])
    expect(()=>candidateRig(r.exercise,partial,models,JSON.stringify(candidate))).toThrow('upper arm guide');
  const model=open(candidate),expected=rig(r.exercise,atlas,radii,extra);
  for (const d of [0,.04,1,0]) {
    model.apply(phaseAt(d,0));
    expected.apply(phaseAt(d,0));
    for (const [i,m] of model.parts.entries())
      expect(Buffer.from(m.geometry.attributes.position.array.buffer).equals(
        Buffer.from(expected.parts[i].geometry.attributes.position.array.buffer))).toBe(true);
  }
  model.dispose();
  expected.dispose();
},20000);

it('bisects two exits for one vertex and ignores a cancelling pair',()=>{
  expect(bisect([1,0,0],[-1,0,0])).toBeUndefined();
  const axis=bisect([1,0,0],[0,1,0])!;
  expect(Math.hypot(...axis)).toBeCloseTo(1);
  expect(axis[0]).toBeCloseTo(Math.SQRT1_2);
  expect(axis[1]).toBeCloseTo(axis[0]);
});

it('rejects a single worse pose even when total intersections decrease',()=>{
  for (const kind of ['muscle','bone','fold'] as const) {
    const series=(...v:number[])=>[{...scan(...v)[0],kind}];
    expect(unsafe(series(4,5,3),series(2,4,4),[[0,1],[2]])).toBe('faces');
    expect(unsafe(series(4,5,3),series(2,4,3),[[0,1],[2]])).toBeUndefined();
    expect(()=>unsafe(series(4,5,3),series(2,4),[[0,1]])).toThrow('Inconsistent');
  }
  const depth=(...v:number[])=>[{...scan()[0],values:v.map(hit)}];
  expect(unsafe(depth(3,3,3),depth(2,2,3.03),[[0,1],[2]])).toBe('sum');
  expect(unsafe(depth(3,3),scan(3,3),[[0,1]])).toBe('unsampled');
});

it('keeps fixed neighbours in the review queue and distinguishes failed attempts',()=>{
  const r=makeReport(),a=r.traces[2];
  const entry={id:'a',other:'c',beforeMm:7.2,afterMm:7,extra:[{...primary,id:'a',other:'c'}],attempts:1};
  r.residual.push(entry);
  const {queue}=delivery(r,models,summary(r),validation);
  expect(queue.residual).toEqual([entry]);
  expect(queue.issues[0].reason).toBe('residual');
  r.residual[0]={...entry,extra:[],reason:'budget'};
  expect(queueFor(r)[0]).toMatchObject({reason:'outside',residualStop:'budget'});
  a.after=depths.map(()=>hit(.99));
  const quiet=relieve(r,[]);
  expect(quiet.residual).toEqual([]);
  expect(quiet.patches).toBe(r.patches);
});

it('selects two stable contacts with a shared surface on the same side',()=>{
  const r=makeReport();
  const [a,b,ac]=r.traces;
  const samples=depths.map((_,i)=>{
    const mm=i===20?9:5;
    return {value:3,pen:{...hit(mm).pen!,insideMm:[0,0,0],nearestMm:[mm,0,0]}};
  });
  const ab={...ac,other:'b',after:samples};
  r.traces=[a,b,ab,{...ac,after:samples}];
  expect(clusters(r,'left')).toEqual([]);
  r.traces.push({...a,id:'c'});
  expect(clusters(r,'left')).toMatchObject([{hub:'a',leaves:['b','c'],index:20}]);
  expect(clusters(r,'right')).toEqual([]);
  samples[21].pen.nearestMm=[-5,0,0];
  expect(clusters(r,'left')[0].index).not.toBe(20);
  samples.forEach((s,i)=>{s.pen.vertex=i;});
  expect(clusters(r,'left')).toEqual([]);
  expect(reshape(r,[]).shapes).toEqual([]);
});

it('covers transient self-crossings between fine samples without training on the volume holdout',()=>{
  expect(shapeGrid).toContain(689/1024);
  expect(shapeGrid.filter(d=>validationDepths.includes(d))).toEqual([]);
  expect(shapeGrid).toContain(1377/2048);
  expect(shapeGrid).toHaveLength(1985);
  const left=1377/2048,right=689/1024;
  const probes=foldTransitions([right,left,1],[71,68,71]);
  expect(probes).toEqual([5509/8192,2755/4096,5511/8192]);
  expect(foldTransitions([10/1024,12/1024],[68,71])).not.toContain(11/1024);
  expect(conflict({kind:'fold'},{value:68},{value:71})).toBe('faces');
});

it('requires both contacts to improve and rejects a worse individual neighbour',()=>{
  expect(merit(.049,2)).toBe(0);
  expect(merit(.3,.3)).toBeGreaterThan(merit(.5,.1));
  const c={kind:'muscle' as const};
  expect(conflict(c,hit(2),hit(1.9))).toBeUndefined();
  expect(conflict(c,hit(2),hit(2.01))).toBe('deeper');
  expect(conflict(c,hit(2),{value:1})).toBe('unsampled');
  expect(conflict(c,hit(2),{...hit(1),value:4})).toBe('faces');
  expect(conflict({kind:'volume'},{value:.04},{value:.05})).toBe('flag');
  expect(()=>conflict(c,{value:NaN},hit(1))).toThrow('Non-finite');
});

it('replays complete linked shapes only, with a smooth taper and versioned radius',async()=>{
  const r=makeReport(),atlas=(await atlasMeshes()).filter(include);
  const center={...primary,radiusMm:3};
  const a={...center,id:primary.other,other:primary.id,vertex:257,radiusMm:6};
  const b={...center,id:'FJ1447',other:primary.id,vertex:220};
  r.patches=[center,a,b];
  const {candidate}=delivery(r,models,summary(r),validation);
  expect(candidate?.format).toBe('arm-fit-v2');
  const open=(patches:Patch[],format='arm-fit-v2')=>candidateRig(r.exercise,atlas,models,JSON.stringify({...candidate,patches,format}));
  expect(()=>open([center,a,b],'arm-fit-v1')).toThrow();
  for (const list of [[],[center,a],[center,a,a],[center,a,{...b,id:b.id+'M'}],
    [center,a,{...b,radiusMm:12}],[center,a,{...b,start:.5,end:.5}],[center,a,{...b,other:a.id}]])
    expect(()=>open(list)).toThrow();
  expect(influence(center,.01)).toBeCloseTo(.5);
  expect(influence(center,.02)).toBe(0);
  const model=open(r.patches),ref=rig(r.exercise,atlas,radii);
  for (const d of [0,.01,.1,0]) {
    ref.apply(phaseAt(d,0));
    model.apply(phaseAt(d,0));
    for (const p of r.patches) {
      const get=(m:typeof model)=>m.parts.find(t=>t.name===p.id)!.geometry.attributes.position.array;
      const orig=get(ref),next=get(model);
      const i=p.vertex!*3;
      const delta=Math.hypot(next[i]-orig[i],next[i+1]-orig[i+1],next[i+2]-orig[i+2]);
      expect(delta*1000).toBeCloseTo(p.offsetMm*influence(p,d),3);
    }
  }
  model.dispose();
  ref.dispose();
},20000);

it('keeps separate peaks on both grids including the change of closest triangle',()=>{
  const x=hit(8),y=hit(8.01);
  y.pen!.face=2;
  const windows=peakWindows([{grid:[0,.25,.75],values:[x,hit(6),x]},
    {grid:[.01,.03,.99],values:[y,hit(8),hit(7)]}]);
  expect(windows.map(w=>[w.start,w.end])).toEqual([[0,.03],[.75,.75]]);
  expect(windows[0].seeds.map(s=>s.reading.pen!.face)).toEqual([2,0]);
  expect(peakWindows([{grid:[0,1],values:[{value:1},{value:0}]}])).toEqual([]);
});

it('rolls back a local improvement if another pair still sets the movement maximum',()=>{
  const r=makeReport(),before=maximum(r.traces)!;
  expect(before).toEqual({id:'a',other:'c',depth:depths[1],mm:7});
  const after={...before,mm:6.7};
  const old=r.traces[2],next={...old,after:old.after.map((v,i)=>i===1?hit(6.7):v)};
  const updated={...r,traces:[...r.traces.slice(0,2),next],patches:[...r.patches,primary],
    sweeps:[{id:'a',other:'c',extra:[primary],beforeMm:7,afterMm:6.7,attempts:1}]};
  const same={before,after:{...before,id:'b'}},better={before,after};
  for (const [standard,fine] of [[same,better],[better,same]]) {
    const out=finish(r,updated,{standard,fine:{...fine,pairs:2}});
    expect(out.patches).toBe(r.patches);
    expect(out.traces).toBe(r.traces);
    expect(out.sweeps[0]).toMatchObject({extra:[],reason:'movement',afterMm:7});
    expect(out.maxima.fine.after).toEqual(before);
  }
  const result=finish(r,updated,{standard:better,fine:{...better,pairs:2}});
  expect(result.traces).toBe(updated.traces);
  expect(result.maxima.fine.after).toEqual(after);
  expect(maximum([...updated.traces,{...old,id:'b'}])?.id).toBe('b');
});

it('preserves a multi-pose plateau and rejects incompatible sweep metadata',async()=>{
  const r=makeReport(),atlas=(await atlasMeshes()).filter(include);
  const p:Patch={...primary,sweep:true,radiusMm:2,start:.2,end:.3};
  r.patches=[...r.patches,p];
  const {candidate}=delivery(r,models,summary(r),validation);
  expect(candidate?.format).toBe('arm-fit-v3');
  const open=(patches:unknown[],format='arm-fit-v3')=>candidateRig(r.exercise,atlas,models,JSON.stringify({...candidate,patches,format}));
  expect(()=>open(r.patches,'arm-fit-v2')).toThrow();
  expect(()=>open(extra)).toThrow();
  for (const change of [{sweep:false},{radiusMm:3},{other:p.id},{other:p.other+'M'},{offsetMm:1}])
    expect(()=>open([{...p,...change}])).toThrow();
  expect(()=>open([p,primary])).toThrow();
  const short:Patch={...p,sweep:'short',end:.205,offsetMm:.125};
  expect(()=>open([{...short,end:.22}])).toThrow();
  expect(()=>open([{...short,offsetMm:.25}])).toThrow();
  expect(influence(short,.207)).toBeCloseTo(.5);
  open([short]).dispose();
  expect(influence(p,.25)).toBe(1);
  expect(influence(p,.3125)).toBeCloseTo(.5);
  expect(influence(p,.34)).toBe(0);
  const model=open(r.patches),ref=rig(r.exercise,atlas,radii,extra);
  for (const d of [.2,.25,.3,.34,.2]) {
    model.apply(phaseAt(d,0));ref.apply(phaseAt(d,0));
    const get=(m:typeof model)=>m.parts.find(t=>t.name===p.id)!.geometry.attributes.position.array;
    const a=get(model),b=get(ref),i=p.vertex!*3;
    expect(1000*Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2])).toBeCloseTo(p.offsetMm*influence(p,d),3);
  }
  model.dispose();ref.dispose();
},20000);
