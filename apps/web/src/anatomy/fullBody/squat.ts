import type { Vector3 } from 'three';
import { ground } from './ground';
import { phaseAt } from './cycle';
import { legOrientation } from './standingRig';
import { bindSquat, dragDepth, squatDepth, squatTravel } from '../squatRig';
import type { MotionDefinition } from './types';

const squat = {
  durationMs:4000,
  initialFocus:()=>({
    center:[0,765,299], span:1860,
    camera:{position:[2860,1140,2136],target:[0,765,299],zoom:1},
  }),
  widthRatio:.66,
  cue:{label:'최저점',phase:.5},
  info:[
    '골반 고리를 위아래로 끌거나 고리에 초점을 두고 위아래 방향키로 자세를 바꾸세요. 구조를 따라갈 때는 왼쪽 골반 고리를 끌고, 시점을 돌리려면 빈 곳을 끌어 보세요.',
    '허벅지와 엉덩이 근육을 고르고 ‘선택만 보기’를 누르면 뼈가 돌아가는 만큼 시점을 맞춰 근육 모양을 비교할 수 있습니다.',
  ],
  control:{
    axis:'y',
    part:'골반',dockOnFollow:true,
    label:'골반을 위아래로 끌어 스쿼트 깊이 조절',
    travel:squatTravel,
    drag:(phase,delta)=>phaseAt(dragDepth(squatDepth(phase),delta),phase),
    step:(phase,direction)=>phaseAt(squatDepth(phase)+direction*.05,phase),
    toggle:phase=>squatDepth(phase)>.5 ? 0 : .5,
  },
  bind(meshes) {
    const apply = bindSquat(meshes);
    const shadow = ground(141);
    let pose:ReturnType<typeof apply>;
    return {
      apply(phase) { pose = apply(squatDepth(phase)); },
      anchor(view:Vector3) {
        const point = pose.pelvis.clone();
        point.x *= Math.tanh(view.x*6);
        return point;
      },
      orientation:mesh=>legOrientation(mesh,pose),
      decoration:shadow,
      dispose() { shadow.geometry.dispose(); shadow.material.dispose(); },
    };
  },
} satisfies MotionDefinition;

export default squat;
