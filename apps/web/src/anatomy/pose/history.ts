import { Vector3 } from 'three';
import { canHang } from './bar';
import { validFloor } from './floor';
import { byId, joints, travel } from './skeleton';
import { anchor, ends, neutral, type Posture, type Result } from './support';

export const poseKey='movement-anatomy.free-pose';
const original='atlas-498dd0e-joints-1';
const pinned='atlas-498dd0e-support-2';
const contact='atlas-498dd0e-contact-3';
const version='atlas-498dd0e-bar-4';
const axes=new Map([...joints.flatMap(j=>j.axes),...travel].map(a=>[a.key,a] as const));

export const encode=({pose,locked,supports,rhythm,floor,bar}:Posture)=>JSON.stringify({
  version,pose,rhythm,floor,bar,locked,supports:supports.map(({id,target,up})=>({id,target:target.toArray(),up:up.toArray()})),
});
function vector(value:unknown) {
  if (!Array.isArray(value)||value.length!==3||!value.every(Number.isFinite)) throw Error();
  return new Vector3().fromArray(value);
}
export function decode(value:string):Posture {
  const {version:edition,pose,rhythm,floor,bar,locked,supports}=JSON.parse(value);
  if (![original,pinned,contact,version].includes(edition) || !pose || typeof pose!=='object' || Array.isArray(pose)) throw Error();
  for (const [key,v] of Object.entries(pose)) {
    if (key==='plantarFit' && v===1 && [contact,version].includes(edition)) continue;
    const axis=axes.get(key);
    if (!axis || typeof v!=='number' || !Number.isFinite(v) || v<axis.min || v>axis.max) throw Error();
    if (edition===original && key.startsWith('offset.')) throw Error();
  }
  if (bar!==undefined && edition!==version) throw Error();
  if (edition===original) return {...neutral,pose};
  if (!Array.isArray(locked) || locked.some(id=>!byId.has(id)) || new Set(locked).size!==locked.length ||
    !Array.isArray(supports) || supports.length>ends.length) throw Error();
  if (rhythm!==undefined) {
    if (!rhythm || typeof rhythm!=='object' || Array.isArray(rhythm)) throw Error();
    for (const [key,amount] of Object.entries(rhythm)) {
      const a=axes.get(key);
      if (!a || !/^(left|right)\.((clavicle|scapula)\.0|shoulder\.[12])$/.test(key) ||
          typeof amount!=='number' || !Number.isFinite(amount) || amount<=0 ||
          (pose[key]??0)-amount<a.min-1e-6) throw Error();
    }
  }
  if (floor!==undefined && (![contact,version].includes(edition) || !validFloor(pose,floor) ||
      supports.some(s=>s.id?.endsWith('.ankle')))) throw Error();
  if (bar!==undefined && (!bar || (bar.pull>0 && bar.grip<100) || !canHang({pose,locked,supports,floor}) ||
      ![bar.grip,bar.pull].every(x=>Number.isFinite(x)&&x>=0&&x<=100))) throw Error();
  const seen=new Set<string>();
  return {pose,rhythm,floor,bar,locked,supports:supports.map(data=>{
    const {id}=data;
    const end=ends.find(j=>j.id===id);
    if (!end || seen.has(id)) throw Error();
    seen.add(id);
    const target=vector(data.target), up=vector(data.up);
    if (Math.abs(up.length()-1)>1e-6 || anchor(pose,end).target.distanceTo(target)>.250001) throw Error();
    return {id,target,up};
  })};
}

type History={past:Posture[]; current:Posture; future:Posture[]; origin?:Posture; limited:boolean};
type Action='undo'|'redo'|'begin'|'cancel'|'end'|((state:Posture)=>Posture|Result);
export const initial:History={past:[],current:neutral,future:[],limited:false};
function same(a:Posture,b:Posture) {
  if (a===b) return true;
  if (a.bar?.grip!==b.bar?.grip || a.bar?.pull!==b.bar?.pull) return false;
  if (a.floor!==b.floor || a.pose.plantarFit!==b.pose.plantarFit) return false;
  if (a.locked.length!==b.locked.length || a.supports.length!==b.supports.length) return false;
  for (const key of axes.keys()) if (Math.abs((a.pose[key]??0)-(b.pose[key]??0))>1e-8 || Math.abs((a.rhythm?.[key]??0)-(b.rhythm?.[key]??0))>1e-8) return false;
  return a.locked.every(id=>b.locked.includes(id)) && a.supports.every(s=>b.supports.some(t=>
    s.id===t.id && s.target.equals(t.target) && s.up.equals(t.up)));
}

function commit(state:History,next:Posture) {
  const previous=state.origin??state.current;
  if (same(previous,next)) {
    return {...state,current:previous,origin:undefined};
  }
  return {past:[...state.past.slice(-49),previous],current:next,future:[],limited:state.limited};
}
export function history(state:History,action:Action):History {
  const {past,current,future,origin}=state;
  switch(action) {
    case 'begin': return origin?state:{...state,origin:current,limited:false};
    case 'end': return origin?commit(state,current):state;
    case 'cancel': return origin?{...state,current:origin,origin:undefined,limited:false}:state;
    case 'undo': return !origin && past.length ?
      {past:past.slice(0,-1),current:past.at(-1)!,future:[current,...future],limited:false}:state;
    case 'redo': return !origin && future.length ?
      {past:[...past,current],current:future[0],future:future.slice(1),limited:false}:state;
    default: {
      const effect=action(current);
      const {state:next,limited}='state' in effect?effect:{state:effect,limited:false};
      return origin?{...state,current:next,limited}:commit({...state,limited},next);
    }
  }
}
