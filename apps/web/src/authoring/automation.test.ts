// @vitest-environment node
import { expect, it } from 'vitest';
import { atlasMeshes } from '../anatomy/fullBody/rigChecks';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { depths, include, limits, summary, type Reading } from './audit';
import { candidateRig } from './candidate';
import { delivery, queueFor } from './delivery';
import { type Patch } from './patch';
import { polish } from './polish';
import { bisect, relieve, unsafe } from './residual';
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
  const shared={before,after:before,raw:before,local:before,balanced:before};
  const report:Parameters<typeof delivery>[0]={
    exercise:'pull-up',radii,rawRadii:radii,patches:extra,localPatches:[],balancedPatches:[],intervalPatches:[],
    structures:{a:{side:'left',label:'A'},b:{side:'left',label:'B'},c:{side:'left',label:'C'}},
    traces:[{...shared,id:'a',kind:'volume'},{...shared,id:'b',kind:'volume'},
      {...shared,id:'a',kind:'muscle',other:'c',before:after,after}],
    pairs:[],reverted:[],rejected:[],unavailable:['b'],steps:[],stops:[],groups:[],skipped:[],
    curves:[],fineGrid:[],neighbourGrid:[],residual:[],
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
