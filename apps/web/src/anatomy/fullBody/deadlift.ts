import { Group, Vector3 } from 'three';
import { barbell } from './barbell';
import { cycle, phaseAt, verticalTravel } from './cycle';
import { bindDeadlift, deadliftPose } from './deadliftRig';
import { ground } from './ground';
import { legOrientation } from './standingRig';
import type { MotionDefinition } from './types';

const floor = deadliftPose(0);
const {travel,drag} = verticalTravel(t=>deadliftPose(t).grip.y);
const move = (phase:number,delta:number)=>delta ? phaseAt(drag(cycle(phase),delta),phase) : phase;

const deadlift = {
  durationMs:4800,
  initialFocus:()=>({
    center:[0,760,105],span:1900,
    camera:{position:[2340,1220,2620],target:[0,760,105],zoom:1},
  }),
  widthRatio:.82,
  cue:{label:'선 자세',phase:.5},
  info:[
    '양손으로 바벨을 잡는 컨벤셔널 데드리프트입니다. 봉 가운데 고리를 위아래로 끌거나 고리에 초점을 두고 위아래 방향키로 움직여 보세요.',
    '근육을 고르고 ‘선택만 보기’를 누르면 바벨과 주변 구조가 숨겨집니다. 허벅지와 엉덩이는 시점도 함께 돌아가 근육의 모양 변화를 볼 수 있습니다.',
  ],
  control:{
    axis:'y',
    label:'바벨을 위아래로 끌어 높이 조절',
    travel,drag:move,
    step:(phase,direction)=>move(phase,direction*.05),
    toggle:phase=>cycle(phase)>.5 ? 0 : .5,
  },
  bind(meshes) {
    const apply = bindDeadlift(meshes);
    const decoration = new Group();
    const shadow = ground(floor.foot.x*1000,-70.4);
    const equipment = barbell(floor.grip.y*1000-shadow.position.y);
    decoration.add(shadow,equipment.bar);
    let pose = floor;
    return {
      apply(phase) {
        pose = apply(cycle(phase));
        equipment.bar.position.set(0,pose.grip.y*1000,pose.grip.z*1000);
      },
      anchor:()=>new Vector3(0,pose.grip.y,pose.grip.z),
      orientation:mesh=>legOrientation(mesh,pose),
      decoration,
      dispose() {
        equipment.dispose();
        shadow.geometry.dispose();
        shadow.material.dispose();
      },
    };
  },
} satisfies MotionDefinition;

export default deadlift;
