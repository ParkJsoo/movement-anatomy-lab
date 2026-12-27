import { expect, it } from 'vitest';
import { Vector2, Vector3 } from 'three';
import { byId, joints, pelvis, solvePose } from './skeleton';
import { anchor, ends, moveEnd, neutral, offsetOf, rotate, toggleLock, toggleSupport, translate, type Posture } from './support';

const joint=(id:string)=>byId.get(id)!;
const foot=ends.slice(2), hand=ends.slice(0,2);
const feet=toggleSupport(neutral,foot);
const project=(p:Vector3)=>new Vector2(p.x,p.y).multiplyScalar(1000);
function check(state:Posture) {
  for(const s of state.supports) {
    expect(anchor(state.pose,joint(s.id)).target.distanceTo(s.target)).toBeLessThanOrEqual(.25);
  }
  for (const a of joints.flatMap(j=>j.axes)) {
    const value=state.pose[a.key]??0;
    expect(value>=a.min && value<=a.max).toBe(true);
  }
}

it('골반 이동은 모든 축과 분절을 같은 거리만큼 옮기고 회전에 섞이지 않는다',()=>{
  const start=rotate(neutral,pelvis,2,30).state;
  const delta=new Vector3(100,-230,140);
  const moved=translate(start,delta).state;
  expect(offsetOf(moved.pose)).toEqual(delta);
  const a=solvePose(start.pose),b=solvePose(moved.pose);
  for (const j of joints) {
    const p=j.center.clone().applyMatrix4(a.get(j)!);
    const q=j.center.clone().applyMatrix4(b.get(j)!);
    expect(q.sub(p).multiplyScalar(1000).distanceTo(delta)).toBeLessThan(1e-8);
  }
  expect(translate(toggleLock(start,pelvis),delta).state.pose).toEqual(start.pose);
  expect(offsetOf(translate(start,new Vector3(Infinity,-9999,9000)).state.pose).toArray()).toEqual([0,-700,700]);
});

it('양발을 지지하고 앉고 일어설 때 앞발 기준점과 모형 한계를 유지한다',()=>{
  let current=feet;
  for(let i=0;i<=40;i++) {
    const t=Math.min(i,40-i);
    const target=new Vector3(0,-10*t,-9*t);
    const {state,limited}=translate(current,target);
    expect(limited).toBe(false);
    expect(offsetOf(state.pose).distanceTo(target)).toBeLessThan(1e-8);
    expect(Math.abs((state.pose['right.knee.0']??0)-(current.pose['right.knee.0']??0))).toBeLessThan(22);
    check(state);
    if (i===20) {
      expect(state.pose['right.knee.0']).toBeGreaterThan(70);
      expect(anchor(state.pose,foot[0]).up.y).toBeCloseTo(1,4);
    }
    current=state;
  }
});

it('머리 위 양손을 고정한 채 몸을 올리고 한쪽을 해제해도 나머지는 고정한다',()=>{
  const lifted=rotate(neutral,joint('right.shoulder'),0,140,true).state;
  const pinned=toggleSupport(lifted,hand);
  const up=translate(pinned,new Vector3(0,100,0));
  expect(up.limited).toBe(false);
  expect(up.state.pose['right.elbow.0']).toBeGreaterThan(35);
  check(up.state);
  const one=toggleSupport(up.state,[hand[0]]);
  expect(one.supports).toEqual([pinned.supports[1]]);
  const moved=moveEnd(one,hand[0],new Vector2(-400,1300),project,true).state;
  expect(moved.pose).not.toEqual(one.pose);
  check(moved);
  expect(moveEnd(one,hand[1],new Vector2(),project,true).state).toBe(one);
});

it('여러 고정 조건은 동시에 적용하고 불가능한 이동을 제한한다',()=>{
  const all=toggleSupport(feet,ends);
  expect(all.supports).toHaveLength(4);
  const moved=translate(all,new Vector3(0,-80,0));
  expect(moved.limited).toBe(false);
  check(moved.state);
  const far=translate(moved.state,new Vector3(400,500,-500));
  expect(far.limited).toBe(true);
  check(far.state);
  expect(toggleSupport(far.state,ends).supports).toHaveLength(0);
});

it('각도 잠금은 좌우 연동, 관절 초기화, 손발 끌기와 지지점 계산에도 적용된다',()=>{
  const left=joint('left.elbow');
  const locked=toggleLock(rotate(neutral,left,0,45).state,left);
  expect(rotate(locked,left,'reset',0).state).toBe(locked);
  expect(rotate(locked,joint('right.elbow'),0,70,true).state.pose['left.elbow.0']).toBe(45);
  for(const end of hand) {
    expect(moveEnd(locked,end,new Vector2(0,1100),project,true).state.pose['left.elbow.0']).toBe(45);
  }
  const straight=toggleLock(feet,joint('right.knee'));
  const drop=translate(straight,new Vector3(0,-200,0));
  expect(drop.limited).toBe(true);
  expect(drop.state.pose['right.knee.0']??0).toBe(0);
  expect(offsetOf(drop.state.pose).y).toBeGreaterThan(-1);
  check(drop.state);
  const changed=rotate(drop.state,joint('right.elbow'),0,60).state;
  expect(changed.pose).toEqual({...drop.state.pose,'right.elbow.0':60});
  expect(translate(toggleLock(changed,joint('right.knee')),new Vector3(0,-120,0)).limited).toBe(false);
});

it('몸통과 발목을 회전할 때도 선택한 지지점을 원래 자리에 유지한다',()=>{
  let s=translate(feet,new Vector3(25,-140,-135)).state;
  for (const [j,i,v] of [[pelvis,2,6],[foot[0],1,5],[joint('left.hip'),2,7]] as const) {
    s=rotate(s,j,i,v).state;
    expect(s.pose[j.axes[i].key]).toBeCloseTo(v);
    check(s);
  }
});

it.each([-10,10])('발목의 안팎 기울기가 %s도일 때 양쪽 발바닥의 방향을 대칭으로 유지한다',angle=>{
  const before=toggleSupport(rotate(neutral,foot[0],1,angle,true).state,foot);
  const {state,limited}=translate(before,new Vector3(0,-10,0));
  expect(limited).toBe(false);
  check(state);
  expect(state.pose['right.knee.0']).toBeCloseTo(state.pose['left.knee.0'],4);
  for (const [i,j] of foot.entries()) {
    expect(anchor(state.pose,j).up.distanceTo(before.supports[i].up)).toBeLessThan(.00001);
  }
});

it('고정 중 직접 바꾼 발목 기울기는 다음 골반 이동에서 되돌아가지 않는다',()=>{
  const start=translate(feet,new Vector3(0,-140,-135)).state;
  const adjusted=rotate(start,foot[1],0,-10).state;
  expect(adjusted.pose['left.ankle.0']).toBe(-10);
  const next=translate(adjusted,new Vector3(0,-141,-135)).state;
  expect(Math.abs(next.pose['left.ankle.0']+10)).toBeLessThan(1);
  expect(next.supports[1].target).toEqual(feet.supports[1].target);
  check(next);
});

it('편 무릎에서도 1mm씩 연속해서 앉을 수 있다',()=>{
  let s=feet;
  for(let y=-1;y>=-10;y--) {
    const {state,limited}=translate(s,new Vector3(0,y,0));
    expect(limited).toBe(false);
    expect(offsetOf(state.pose).y).toBe(y);
    s=state;
    check(s);
  }
});

it.each(['wrist','ankle'])('움직일 축이 모두 잠긴 %s 드래그는 제한을 알린다',part=>{
  const limb=part==='wrist'?['shoulder','elbow']:['hip','knee'];
  const state=limb.reduce((s,id)=>toggleLock(s,joint('right.'+id)),neutral);
  expect(moveEnd(state,joint('right.'+part),new Vector2(0,1100),project,false)).toEqual({state,limited:true});
});
