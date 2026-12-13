import { useState } from 'react';
import type { createHandPose } from './handPose';
import type { HandSolution } from './handIK';
import type { Overlay } from './elbowViewport';

export type Goal = {y:number; z:number};
export type Reach = {pose:ReturnType<typeof createHandPose>; goal:Goal; result:HandSolution};
type Props = { reach:Reach; change:(goal:Goal)=>void };
const degrees=(n:number)=>Number(n.toFixed(1))+'°';

export function HandHandle({reach,change,point}:Props & {point:NonNullable<Overlay['reach']>['goal']}) {
  const {y,z}=reach.goal;
  return <div data-wrist="" data-goal="" tabIndex={0} role="group" aria-label="손끝 목표점 · 방향키로 이동"
    style={{left:point.x,top:point.y}} onKeyDown={event=>{
      const step=event.shiftKey?5:1;
      const by:Record<string,number[]>={ArrowRight:[0,step],ArrowUp:[step,0],ArrowLeft:[0,-step],ArrowDown:[-step,0]};
      if (!Object.hasOwn(by,event.key)) return;
      event.preventDefault();
      const [dy,dz]=by[event.key];
      change({y:y+dy,z:z+dz});
    }} />;
}

export function HandReading({result}:{result:HandSolution}) {
  return <div className="hand-reading">
    <span role="status">{result.reached?'목표 도달':'범위 밖'}</span>
    <div>팔꿈치 <b>{degrees(result.elbow)}</b></div>
    <div>손목 <b>{degrees(result.wrist)}</b></div>
  </div>;
}

// Keep the scale fixed while returning from a target far outside the band.
function FineRange({label,value,from,to,change}:{
  label:string; value:number; from:number; to:number; change:(n:number)=>void;
}) {
  const [held,hold]=useState<number>();
  return <input type="range" aria-label={label}
    min={Math.min(from,Math.floor(held ?? value))} max={Math.max(to,Math.ceil(held ?? value))}
    onPointerDown={()=>hold(value)} onPointerUp={()=>hold(undefined)}
    onPointerCancel={()=>hold(undefined)} onBlur={()=>hold(undefined)}
    step=".1" value={value} onChange={e=>change(e.currentTarget.valueAsNumber)} />;
}

export function HandControls({reach,change,side,reset}:Props & {side:boolean; reset:()=>void}) {
  const {pose,goal,result}=reach;
  const dy=pose.pivot.y-goal.y, dz=goal.z-pose.pivot.z;
  const distance=Math.hypot(dy,dz);
  const angle=Math.atan2(dz,dy);
  const polar=(r:number,a:number)=>change({y:pose.pivot.y-r*Math.cos(a),z:pose.pivot.z+r*Math.sin(a)});
  return <div className="hand-controls">
    <p className="elbow-instruction">{side?'고리를 끌거나 초록 띠를 눌러 보세요.':'옆에서 조작을 누르면 목표 고리가 보여요.'}</p>
    <p>{!side?'아래 막대로 목표를 옮기면서 자세를 확인하세요.':result.reached?'띠 안에서는 중지 끝마디뼈의 중심이 목표에 닿아요.':'주황 고리가 목표예요. 손끝은 초록 점에서 멈춰요.'}</p>
    <div className="goal-examples">
      <button onClick={()=>{reset();change(pose.tipAt(0,0));}}>시작</button>
      <button onClick={()=>{reset();change(pose.tipAt(35,13));}}>중간</button>
      <button onClick={()=>{reset();change(pose.tipAt(75,26));}}>끝</button>
      <button onClick={()=>{reset();polar(475,.94);}}>범위 밖 예시</button>
    </div>
    <label>목표 방향 <span>{degrees(angle*180/Math.PI)}</span>
      <FineRange label="아래쪽 기준 목표 방향" from={10} to={110} value={angle*180/Math.PI}
        change={n=>polar(distance,n*Math.PI/180)} />
    </label>
    <label>팔꿈치에서 목표까지 <span>{distance.toFixed(1)} mm</span>
      <FineRange label="팔꿈치에서 목표까지 거리" from={370} to={410} value={distance}
        change={n=>polar(n,angle)} />
    </label>
    <small>모형을 옆에서 본 거리와 방향이에요. 팔꿈치에서 바로 아래가 0°예요.</small>
  </div>;
}
