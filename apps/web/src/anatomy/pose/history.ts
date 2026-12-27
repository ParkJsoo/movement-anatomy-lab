import { joints, type Pose } from './skeleton';

export const poseKey='movement-anatomy.free-pose';
const version='atlas-498dd0e-joints-1';
const axes=new Map(joints.flatMap(j=>j.axes.map(a=>[a.key,a] as const)));

export const encode=(pose:Pose)=>JSON.stringify({version,pose});
export function decode(value:string):Pose {
  const {version:edition,pose}=JSON.parse(value);
  if (edition!==version || !pose || typeof pose!=='object' || Array.isArray(pose)) throw Error();
  for (const [key,v] of Object.entries(pose)) {
    const axis=axes.get(key);
    if (!axis || typeof v!=='number' || !Number.isFinite(v) || v<axis.min || v>axis.max) throw Error();
  }
  return pose;
}

type History={past:Pose[]; current:Pose; future:Pose[]; origin?:Pose};
type Action='undo'|'redo'|'begin'|'cancel'|'end'|((pose:Pose)=>Pose);
export const initial:History={past:[],current:{},future:[]};
function commit(state:History,next:Pose) {
  const previous=state.origin??state.current;
  if (Array.from(axes.keys()).every(k=>(previous[k]??0)===(next[k]??0))) {
    return {...state,current:previous,origin:undefined};
  }
  return {past:[...state.past.slice(-49),previous],current:next,future:[]};
}
export function history(state:History,action:Action):History {
  const {past,current,future,origin}=state;
  switch(action) {
    case 'begin': return origin?state:{...state,origin:current};
    case 'end': return origin?commit(state,current):state;
    case 'cancel': return origin?{...state,current:origin,origin:undefined}:state;
    case 'undo': return !origin && past.length ?
      {past:past.slice(0,-1),current:past.at(-1)!,future:[current,...future]}:state;
    case 'redo': return !origin && future.length ?
      {past:[...past,current],current:future[0],future:future.slice(1)}:state;
    default: return origin?{...state,current:action(current)}:commit(state,action(current));
  }
}
