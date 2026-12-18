import { Vector3 } from 'three';
import { cycle, heightControl } from './cycle';
import { hang, latInfo } from './hanging';
import { addLats } from './latissimus';
import { pullArms } from './pullArms';
import { rad, setLegSupport } from './standingRig';
import type { MotionDefinition } from './types';

function playback(straight:boolean) {
  return {
    durationMs:straight ? 3000 : 4200,
    cue:{label:straight ? '어깨 내리기' : '턱이 봉 위로',phase:.5},
    info:[
      straight ? '팔을 편 채 어깨를 내리고 다시 매달립니다.' : '손등이 얼굴 쪽을 향하는 풀업입니다.',
      '골반 고리를 위로 끌어 몸을 올리거나 방향키로 높이를 바꿔 보세요.',
      '풀업과 견갑 풀업을 누르면 같은 진행 지점으로 전환합니다. 매달림과 각 동작의 최고점을 기준으로 맞춥니다. 한 주기는 풀업 4.2초, 견갑 풀업 3초이며 이동 높이도 다릅니다.',
      latInfo,
    ],
    control:heightControl(t=>-pullArms(t,straight).bar.y,'골반','풀업 높이 조절'),
  };
}

export function pulling(straight:boolean):MotionDefinition {
  return {
    ...playback(straight),
    comparison:{id:straight?'pull-up':'scapular-pull-up',...playback(!straight)},
    priority:['넓은등근','어깨뼈','위팔뼈'],
    initialFocus:()=>({
      center:[0,1040,0],span:2540,
      camera:{position:[1650,1170,-3150],target:[0,1040,0],zoom:1},
    }),
    widthRatio:.55,
    addSurfaces:addLats,
    bind(meshes) {
      setLegSupport(meshes,0,20*rad,-5*rad,26*rad);
      const rig = hang(meshes,straight);
      return {
        ...rig,
        anchor:()=>new Vector3(0,.811,.08),
        apply(phase,alternate=false) {
          const progress = cycle(phase);
          const armStraight = alternate ? !straight : straight;
          rig.suspend(pullArms(progress,armStraight),progress,armStraight);
        },
      };
    },
  };
}
