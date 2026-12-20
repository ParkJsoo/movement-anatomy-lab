import { Vector3, type Mesh } from 'three';
import { bindBackShape } from '../materialStudy/shape';
import { fibreField } from '../materialStudy/fibres';
import { lighting, tissue } from '../materialStudy/light';
import { bindFit } from './bindFit';
import { pullFit, scapularFit } from './muscleFits';
import { cycle, heightControl, phaseAt } from './cycle';
import { hang, latInfo } from './hanging';
import { addLats } from './latissimus';
import { pullArms } from './pullArms';
import { rad, setLegSupport } from './standingRig';
import type { MotionDefinition } from './types';

function muscleMaterial(mesh:Mesh) {
  mesh.geometry.setAttribute('fibre',fibreField(mesh));
  return tissue();
}

function playback(straight:boolean) {
  return {
    muscleMaterial:straight ? undefined : muscleMaterial,
    muscleFit:straight ? {id:'FJ1468',phase:phaseAt(334/512,0)} : {id:'FJ1478',phase:phaseAt(448/512,0)},
    durationMs:straight ? 3000 : 4200,
    cue:{label:straight ? '어깨 내리기' : '턱이 봉 위로',phase:.5},
    info:[
      straight ? '팔을 편 채 어깨를 내리고 다시 매달립니다.' : '손등이 얼굴 쪽을 향하는 풀업입니다.',
      '골반 고리를 위로 끌어 몸을 올리거나 방향키로 높이를 바꿔 보세요.',
      '풀업과 견갑 풀업을 누르면 같은 진행 지점으로 전환합니다. 매달림과 각 동작의 최고점을 기준으로 맞춥니다. 한 주기는 풀업 4.2초, 견갑 풀업 3초이며 이동 높이도 다릅니다.',
      latInfo,
      ...straight ? [] : ['등에서 겨드랑이로 이어지는 넓은등근과 등세모근 아래부분의 형태를 보정했습니다. 표면에 그린 결은 방향을 설명하기 위한 근사 표현입니다. 밝기는 근활성도를 나타내지 않습니다.'],
    ],
    control:heightControl(t=>-pullArms(t,straight).bar.y,'골반','풀업 높이 조절'),
  };
}

export function pulling(straight:boolean):MotionDefinition {
  return {
    ...playback(straight),
    lighting,
    comparison:{id:straight?'pull-up':'scapular-pull-up',...playback(!straight)},
    // Frame the whole excursion in stage millimetres. Only an explicitly
    // selected structure can move the camera during playback.
    backFocus(view) {
      // The comparison opens paused at the ascent midpoint, at fibre scale.
      if (view==='detail') {
        const y = 1140 + 1000*(pullArms(0).bar.y-pullArms(.5).bar.y);
        return {
          view,center:[0,y,25],span:760,widthRatio:860/760,
          camera:{position:[0,y,-3375],target:[0,y,25],zoom:1.29},
        };
      }
      const bar = view==='bar';
      const y = bar ? 1480 : 1400;
      return {
        view, center:[0,y,25], span:bar ? 1450 : 1120,
        widthRatio:bar ? 1300/1450 : 690/1120,
        camera:{position:[view==='angle'?2300:0,y,-3375],target:[0,y,25],zoom:1},
      };
    },
    initialFocus:()=>({
      center:[0,1040,0],span:2540,
      camera:{position:[1650,1170,-3150],target:[0,1040,0],zoom:1},
    }),
    widthRatio:.55,
    addSurfaces:addLats,
    bind(meshes) {
      setLegSupport(meshes,0,20*rad,-5*rad,26*rad);
      const rig = hang(meshes,straight);
      // Keep the 21 calibrated surfaces intact, including both deltoids.
      const back = bindBackShape(meshes);
      const pull = bindFit(meshes,pullFit), scapular = bindFit(meshes,scapularFit);
      return {
        ...rig,
        anchor:()=>new Vector3(0,.811,.08),
        apply(phase,alternate=false,original=false) {
          const progress = cycle(phase);
          const armStraight = alternate ? !straight : straight;
          const pose = pullArms(progress,armStraight);
          const fit = original ? undefined : armStraight ? scapular : pull;
          rig.suspend(pose,progress,armStraight,fit?.radii);
          fit?.apply(pose,progress);
          back(phase,!original && !armStraight);
        },
      };
    },
  };
}
