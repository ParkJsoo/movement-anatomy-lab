import { MathUtils, Matrix3, Matrix4, Vector3, type Vector2 } from 'three';
import { byId, localMatrix, opposite, pelvis, setAngle, solvePose, travel, type Joint, type Pose } from './skeleton';
import { controlled, displacement, type Bar } from './bar';
import { heelTravel, lower, maxLift, planted } from './floor';
import { reach, reachChain } from './reach';

export type Support={id:string; target:Vector3; up:Vector3};
export type Posture={pose:Pose; rhythm?:Pose; floor?:number; bar?:Bar; locked:readonly string[]; supports:readonly Support[]};
export const neutral:Posture={pose:{},locked:[],supports:[]};
export const ends=['right.wrist','left.wrist','right.ankle','left.ankle'].map(id=>byId.get(id)!);

// Approximate palm and sole points in the original atlas, with targets in world mm.
function contact(end:Joint) {
  const side=end.side==='right'?-1:1;
  return end.part==='ankle'?new Vector3(.105*side,-.068,.180):new Vector3(.26*side,.754,.131);
}
export function anchor(pose:Pose,end:Joint):Support {
  const frame=solvePose(pose).get(end)!;
  return {id:end.id,target:contact(end).applyMatrix4(frame).multiplyScalar(1000),
    up:new Vector3(0,1,0).transformDirection(frame)};
}

export function toggleSupport(state:Posture,targets:Joint[]):Posture {
  if (state.bar || (state.floor!==undefined && targets.some(lower))) return state;
  const add=targets.filter(j=>ends.includes(j)&&!state.supports.some(s=>s.id===j.id));
  const supports=add.length ? [...state.supports,...add.map(j=>anchor(state.pose,j))]
    :state.supports.filter(s=>!targets.some(j=>j.id===s.id));
  return {...state,supports};
}
// A manually oriented (or just unlocked) ankle supplies the new resting
// normal. The original world target must never be re-sampled while pinned.
function rememberNormal(state:Posture,joint:Joint):Posture {
  if (joint.part!=='ankle') return state;
  return {...state,supports:state.supports.map(s=>s.id===joint.id?
    {...s,up:anchor(state.pose,joint).up}:s)};
}

export function toggleLock(state:Posture,joint:Joint):Posture {
  if (state.bar && controlled(joint)) return state;
  const ids=state.locked;
  if (ids.includes(joint.id)) return rememberNormal({...state,locked:ids.filter(id=>id!==joint.id)},joint);
  return {...state,locked:[...ids,joint.id]};
}

const tolerance=.25;
type Control={joint:Joint; index:number; key:string};

// Solve one limb at a time. They share the requested root and trunk, which
// stay fixed during this solve. An infeasible limb rejects the whole trial.
function fit(pose:Pose,s:Support,locked:readonly string[],manual:Set<string>):Pose|undefined {
  const end=byId.get(s.id)!;
  const {base,bend}=reachChain(end)!;
  const leg=end.part==='ankle';
  const blade=!leg && (pose[base.axes[0].key]??0)>=100 ? base.parent : undefined;
  const parent=new Matrix4();
  for (let j=blade?blade.parent:base.parent;j;j=j.parent) parent.premultiply(localMatrix(j,pose));
  const radius=leg?new Matrix4():localMatrix(end.parent!,pose);
  const point=contact(end);
  const free=(j:Joint,i:number)=>!locked.includes(j.id)&&!manual.has(j.axes[i].key);
  const controls:Control[]=[base,bend].flatMap(joint=>joint.axes.flatMap(({key},index)=>
    free(joint,index) && !(leg && index===2)?[{joint,index,key}]:[]));

  if (blade && free(blade,0)) controls.push({joint:blade,index:0,key:blade.axes[0].key});
  function proximal(q:Pose) {
    const m=parent.clone();
    if (blade) m.multiply(localMatrix(blade,q));
    return m.multiply(localMatrix(base,q)).multiply(localMatrix(bend,q)).multiply(radius);
  }
  function sample(q:Pose) {
    const m=proximal(q);
    if (leg && !locked.includes(end.id)) {
      // Match the original sole normal as far as ankle limits permit.
      const u=s.up.clone().transformDirection(m.clone().invert());
      if (free(end,0)) q=setAngle(q,end,0,MathUtils.radToDeg(Math.atan2(-u.z,u.y)));
      if (free(end,1)) q=setAngle(q,end,1,-end.axes[1].direction.z*MathUtils.radToDeg(Math.asin(MathUtils.clamp(u.x,-1,1))));
    }
    const p=point.clone().applyMatrix4(m.multiply(localMatrix(end,q))).multiplyScalar(1000);
    return {q,p,error:p.distanceTo(s.target)};
  }
  const unchanged=point.clone().applyMatrix4(proximal(pose).multiply(localMatrix(end,pose))).multiplyScalar(1000);
  if (unchanged.distanceTo(s.target)<.01) return pose;
  let best=sample(pose);
  if (!controls.length) return best.error<=tolerance?best.q:undefined;
  // At a straight limb the first derivative cannot shorten it. Seed a bend
  // and compensate at the proximal joint before solving the remaining error.
  if (free(bend,0) && free(base,1) && (pose[bend.axes[0].key]??0)<8 && best.error>.01) {
    const flex=base.axes[1].key;
    for(const angle of [2,5,9,14]) for(const sign of [1,-1]) {
      const seed=sample(setAngle(setAngle(pose,bend,0,angle),base,1,(pose[flex]??0)+sign*angle/2));
      if (seed.error<best.error) best=seed;
    }
  }
  for (let pass=0;pass<22 && best.error>.01;pass++) {
    const {p,q}=best;
    const residual=s.target.clone().sub(p);
    // Damped least squares, J^T (JJ^T + lambda I)^-1 delta. Solve in
    // three dimensions regardless of the number of unlocked angles.
    const jac=controls.map(({joint,index,key})=>{
      const v=q[key]??0;
      const step=v+.05>joint.axes[index].max?-.05:.05;
      return sample(setAngle(q,joint,index,v+step)).p.sub(p).divideScalar(step);
    });
    // A saturated shoulder must not consume the step needed by the blade.
    // Remove outward directions at their bounds and re-solve the free axes.
    let delta:number[];
    for (;;) {
      const gram=new Matrix3().multiplyScalar(.025);
      for (const column of jac) {
        const entries=column.toArray();
        entries.forEach((x,i)=>entries.forEach((y,j)=>{gram.elements[i*3+j]+=x*y;}));
      }
      const step=residual.clone().applyMatrix3(gram.invert());
      delta=jac.map(column=>column.dot(step));
      const blocked=controls.findIndex(({joint,index,key},i)=>{
        const {min,max}=joint.axes[index], angle=q[key]??0;
        return (angle>=max && delta[i]>0)||(angle<=min && delta[i]<0);
      });
      if (blocked<0) break;
      jac[blocked].setScalar(0);
    }
    const scale=Math.min(1,24/Math.max(...delta.map(Math.abs)));
    let improved=false;
    for (const factor of [1,.5,.25,.125]) {
      let next=q;
      controls.forEach(({joint,index,key},i)=>{
        next=setAngle(next,joint,index,(q[key]??0)+scale*factor*delta[i]);
      });
      const trial=sample(next);
      if (trial.error<best.error-1e-7) {best=trial;improved=true;break;}
    }
    if (!improved) break;
  }
  return best.error<=tolerance?best.q:undefined;
}

export type Result={state:Posture; limited:boolean};
function resolve(state:Posture,requested:Pose,manual:Set<string>,lift=state.floor):Result {
  const keys=[...manual].filter(k=> (requested[k]??0)!==(state.pose[k]??0));
  if (!keys.length && lift===state.floor) return {state,limited:false};
  // Edits on another branch must not re-solve a limb already within tolerance.
  const affected=state.supports.filter(s=>{
    for (let j:Joint|undefined=byId.get(s.id);j;j=j.parent) {
      if (j.axes.some(a=>keys.includes(a.key))) return true;
    }
    return travel.some(a=>keys.includes(a.key));
  });
  function trial(t:number) {
    const next={...state.pose};
    for(const key of keys) next[key]=MathUtils.lerp(next[key]??0,requested[key]??0,t);
    const floor=lift===undefined?undefined:MathUtils.lerp(state.floor??0,lift,t);
    if (floor!==undefined && lift!==state.floor) {
      const shift=offsetOf(state.pose).add(heelTravel(floor)).sub(heelTravel(state.floor??0));
      travel.forEach((a,i)=>{next[a.key]=shift.getComponent(i);});
    }
    const onFloor=floor!==undefined && (floor!==state.floor || keys.some(k=>k.startsWith('offset.')||k.startsWith('pelvis.')));
    let pose:Pose|undefined=onFloor?planted(next,floor,state.locked,state.pose):next;
    if (!pose) return;
    for(const support of affected) {
      const solved=fit(pose,support,state.locked,manual);
      if (!solved) return;
      pose=solved;
    }
    return {...state,pose,floor};
  }
  const result=trial(1);
  if (result) return {state:result,limited:false};
  let lo=0,hi=1,last=state;
  for (let i=0;i<9;i++) {
    const t=(lo+hi)/2, partial=trial(t);
    if (partial) {lo=t;last=partial;} else hi=t;
  }
  return {state:last,limited:true};
}

// Keep only contributions still present after a manual edit or an IK step.
function rememberRhythm(before:Posture,next:Posture,linked=new Set<string>()) {
  if (before===next) return next;
  const rhythm={...before.rhythm};
  for (const key of new Set([...Object.keys(rhythm),...linked])) {
    const delta=(next.pose[key]??0)-(before.pose[key]??0);
    if (!delta) continue;
    const amount=linked.has(key)?(rhythm[key]??0)+delta:0;
    if (amount>1e-8) rhythm[key]=amount;
    else delete rhythm[key];
  }
  return {...next,rhythm:Object.keys(rhythm).length?rhythm:undefined};
}

export function translate(state:Posture,offset:Vector3):Result {
  if (state.bar || state.locked.includes(pelvis.id)) return {state,limited:true};
  const requested={...state.pose};
  travel.forEach(({key,min,max},i)=>{
    const value=offset.getComponent(i);
    if (Number.isFinite(value)) requested[key]=MathUtils.clamp(value,min,max);
  });
  const result=resolve(state,requested,new Set(travel.map(a=>a.key)));
  return {...result,state:rememberRhythm(state,result.state)};
}
export const offsetOf=(q:Pose)=>new Vector3(...travel.map(a=>q[a.key]??0));
export function rotate(state:Posture,j:Joint,index:number|'reset',v:number,mirror=false,coupled=true):Result {
  if ((state.bar && controlled(j)) || state.locked.includes(j.id) || (state.floor!==undefined && lower(j))) return {state,limited:true};
  let requested=state.pose;
  const manual=new Set<string>(), linked=new Set<string>();
  for (const joint of mirror && opposite(j)!==j?[j,opposite(j)]:[j]) {
    if (state.locked.includes(joint.id)) continue;
    joint.axes.forEach((a,i)=>{
      if (index!==i && index!=='reset') return;
      requested=setAngle(requested,joint,i,index==='reset'?0:v);
      manual.add(a.key);
    });
    // Apply only the change in shoulder rhythm, retaining manual offsets.
    // Independent or pinned arms stay under the existing constraint solver.
    if (coupled && joint.part==='shoulder' && (index===0 || index==='reset') &&
        !state.supports.some(s=>s.id===joint.side+'.wrist')) {
      const blade=joint.parent!, clavicle=blade.parent!;
      const key=joint.axes[0].key;
      const delta=(from:number)=>MathUtils.smoothstep(requested[key]??0,from,140)
        -MathUtils.smoothstep(state.pose[key]??0,from,140);
      const follow=(part:Joint,i:number,change:number)=>{
        if (!change || state.locked.includes(part.id)) return;
        const axis=part.axes[i].key;
        const applied=Math.max(change,-(state.rhythm?.[axis]??0));
        if (!applied) return;
        requested=setAngle(requested,part,i,(state.pose[axis]??0)+applied);
        linked.add(axis);
        manual.add(axis);
      };
      follow(clavicle,0,9*delta(25));
      follow(blade,0,14*delta(25));
      if (index===0) {
        // Bring the high reach slightly forward so the humerus clears the
        // blade when the elbows start to bend under fixed palms.
        const room=Math.max(0,25-(state.pose[joint.axes[1].key]??0));
        follow(joint,1,Math.min(room,25*delta(60)));
        follow(joint,2,42*delta(90));
      }
    }
  }
  const result=resolve(state,requested,manual);
  result.state=rememberRhythm(state,result.state,linked);
  for (const end of ends) {
    if (end.axes.some(a=>manual.has(a.key) && state.pose[a.key]!==result.state.pose[a.key])) {
      result.state=rememberNormal(result.state,end);
    }
  }
  return result;
}

export function moveEnd(state:Posture,j:Joint,target:Vector2,project:(p:Vector3)=>Vector2,mirror:boolean):Result {
  const chain=reachChain(j);
  if (!chain || (state.bar && controlled(j)) || (state.floor!==undefined && lower(j)) || state.supports.some(s=>s.id===j.id) ||
      (state.locked.includes(chain.base.id) && state.locked.includes(chain.bend.id))) {
    return {state,limited:true};
  }
  const both=mirror&&!state.supports.some(s=>s.id===opposite(j).id);
  const shift=state.bar && displacement(state.bar.pull);
  const pose=reach(state.pose,j,target,shift?p=>project(p.add(shift)):project,both,state.locked);
  return {state:rememberRhythm(state,{...state,pose}),limited:false};
}

export function setFloor(state:Posture):Result {
  if (state.bar) return {state,limited:true};
  if (state.floor!==undefined) return {state:{...state,floor:undefined},limited:false};
  if (state.supports.some(s=>s.id.endsWith('.ankle'))) return {state,limited:true};
  const pose=planted(state.pose,0,state.locked,state.pose);
  return pose?{state:{...state,pose,floor:0},limited:false}:{state,limited:true};
}

export function liftHeels(state:Posture,lift:number):Result {
  if (state.floor===undefined || state.locked.includes(pelvis.id) ||
      !Number.isFinite(lift) || lift<0 || lift>maxLift) return {state,limited:true};
  const delta=heelTravel(lift).sub(heelTravel(state.floor));
  const q=offsetOf(state.pose).add(delta);
  const requested={...state.pose};
  for(const [i,a] of travel.entries()) {
    if (q.getComponent(i)<a.min || q.getComponent(i)>a.max) return {state,limited:true};
    requested[a.key]=q.getComponent(i);
  }
  const result=resolve(state,requested,new Set(travel.map(a=>a.key)),lift);
  return {...result,state:rememberRhythm(state,result.state)};
}
