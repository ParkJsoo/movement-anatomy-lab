import { Vector3 } from 'three';
import { cycle, heightControl } from './cycle';
import { hang, latInfo } from './hanging';
import { addLats } from './latissimus';
import { pullArms } from './pullArms';
import { rad, setLegSupport } from './standingRig';
import type { MotionDefinition } from './types';

export function pulling(straight:boolean):MotionDefinition {
  return {
    durationMs:straight ? 3000 : 4200,
    initialFocus:()=>({
      center:[0,1040,0],span:2540,
      camera:{position:[1650,1170,-3150],target:[0,1040,0],zoom:1},
    }),
    widthRatio:.55,
    cue:{label:straight ? '어깨 내리기' : '턱이 봉 위로',phase:.5},
    info:[
      straight ? '팔을 편 채 어깨를 내리고 다시 매달립니다.' : '손등이 얼굴 쪽을 향하는 풀업입니다.',
      '골반 고리를 위로 끌어 몸을 올리거나 방향키로 높이를 바꿔 보세요.',
      latInfo,
    ],
    addSurfaces:addLats,
    boneView:{label:'광배근과 뼈 보기',muscles:['latissimus-left','latissimus-right']},
    control:heightControl(t=>-pullArms(t,straight).bar.y,'골반','풀업 높이 조절'),
    bind(meshes) {
      setLegSupport(meshes,0,20*rad,-5*rad,26*rad);
      const rig = hang(meshes,straight);
      return {
        ...rig,
        anchor:()=>new Vector3(0,.811,.08),
        apply(phase) {
          const progress = cycle(phase);
          rig.suspend(pullArms(progress,straight),progress);
        },
      };
    },
  };
}
