import { MathUtils, Matrix3, Matrix4, Vector3, type Vector2 } from 'three';
import { byId, localMatrix, opposite, pelvis, setAngle, solvePose, travel, type Joint, type Pose } from './skeleton';
import { reach, reachChain } from './reach';

export type Support={id:string; target:Vector3; up:Vector3};
export type Posture={pose:Pose; locked:readonly string[]; supports:readonly Support[]};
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
  const parent=new Matrix4();
  for (let j=base.parent;j;j=j.parent) parent.premultiply(localMatrix(j,pose));
  const radius=leg?new Matrix4():localMatrix(end.parent!,pose);
  const point=contact(end);
  const free=(j:Joint,i:number)=>!locked.includes(j.id)&&!manual.has(j.axes[i].key);
  const controls:Control[]=[base,bend].flatMap(joint=>joint.axes.flatMap(({key},index)=>
    free(joint,index) && !(leg && index===2)?[{joint,index,key}]:[]));

  function sample(q:Pose) {
    const m=parent.clone().multiply(localMatrix(base,q)).multiply(localMatrix(bend,q)).multiply(radius);
    if (leg && !locked.includes(end.id)) {
      // Match the original sole normal as far as ankle limits permit.
      const u=s.up.clone().transformDirection(m.clone().invert());
      if (free(end,0)) q=setAngle(q,end,0,MathUtils.radToDeg(Math.atan2(-u.z,u.y)));
      if (free(end,1)) q=setAngle(q,end,1,-end.axes[1].direction.z*MathUtils.radToDeg(Math.asin(MathUtils.clamp(u.x,-1,1))));
    }
    const p=point.clone().applyMatrix4(m.multiply(localMatrix(end,q))).multiplyScalar(1000);
    return {q,p,error:p.distanceTo(s.target)};
  }
  const unchanged=point.clone().applyMatrix4(parent.clone().multiply(localMatrix(base,pose))
    .multiply(localMatrix(bend,pose)).multiply(radius).multiply(localMatrix(end,pose))).multiplyScalar(1000);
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
    const gram=new Matrix3().multiplyScalar(.025);
    for (const column of jac) {
      const entries=column.toArray();
      entries.forEach((x,i)=>entries.forEach((y,j)=>{gram.elements[i*3+j]+=x*y;}));
    }
    residual.applyMatrix3(gram.invert());
    const delta=jac.map(column=>column.dot(residual));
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
function resolve(state:Posture,requested:Pose,manual:Set<string>):Result {
  const keys=[...manual].filter(k=> (requested[k]??0)!==(state.pose[k]??0));
  if (!keys.length) return {state,limited:false};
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
    let pose:Pose=next;
    for(const support of affected) {
      const solved=fit(pose,support,state.locked,manual);
      if (!solved) return;
      pose=solved;
    }
    return {...state,pose};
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

export function translate(state:Posture,offset:Vector3):Result {
  if (state.locked.includes(pelvis.id)) return {state,limited:true};
  const requested={...state.pose};
  travel.forEach(({key,min,max},i)=>{
    const value=offset.getComponent(i);
    if (Number.isFinite(value)) requested[key]=MathUtils.clamp(value,min,max);
  });
  return resolve(state,requested,new Set(travel.map(a=>a.key)));
}
export const offsetOf=(q:Pose)=>new Vector3(...travel.map(a=>q[a.key]??0));
export function rotate(state:Posture,j:Joint,index:number|'reset',v:number,mirror=false):Result {
  if (state.locked.includes(j.id)) return {state,limited:true};
  let requested=state.pose;
  const manual=new Set<string>();
  for (const joint of mirror && opposite(j)!==j?[j,opposite(j)]:[j]) {
    if (state.locked.includes(joint.id)) continue;
    joint.axes.forEach((a,i)=>{
      if (index!==i && index!=='reset') return;
      requested=setAngle(requested,joint,i,index==='reset'?0:v);
      manual.add(a.key);
    });
  }
  const result=resolve(state,requested,manual);
  for (const end of ends) {
    if (end.axes.some(a=>manual.has(a.key) && state.pose[a.key]!==result.state.pose[a.key])) {
      result.state=rememberNormal(result.state,end);
    }
  }
  return result;
}

export function moveEnd(state:Posture,j:Joint,target:Vector2,project:(p:Vector3)=>Vector2,mirror:boolean):Result {
  const chain=reachChain(j);
  if (!chain || state.supports.some(s=>s.id===j.id) ||
      (state.locked.includes(chain.base.id) && state.locked.includes(chain.bend.id))) {
    return {state,limited:true};
  }
  const both=mirror&&!state.supports.some(s=>s.id===opposite(j).id);
  const pose=reach(state.pose,j,target,project,both,state.locked);
  return {state:{...state,pose},limited:false};
}
