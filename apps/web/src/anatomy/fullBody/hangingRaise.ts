import { Vector3 } from 'three';
import { cycle, heightControl } from './cycle';
import { hang, latInfo } from './hanging';
import { addLats } from './latissimus';
import { bindRaisedLegs, raisedLegs } from './legRaise';
import { pullArms } from './pullArms';
import { legOrientation, rad } from './standingRig';
import type { MotionDefinition } from './types';

const lateral = new Vector3(1,0,0);

export function hangingRaise(bent:boolean):MotionDefinition {
  const arms = pullArms(0);
  const angle = (progress:number)=>progress*(bent ? 5 : 8)*rad;
  const point = (pose:ReturnType<typeof raisedLegs>)=>bent ? pose.leg : pose.foot;
  const height = (progress:number)=>point(raisedLegs(progress,bent)).sub(arms.bar).applyAxisAngle(lateral,angle(progress)).y;
  const part = bent ? '무릎' : '발목';
  return {
    durationMs:4000,
    initialFocus:()=>({
      center:[0,935,195],span:2430,
      camera:{position:[2870,1210,2010],target:[0,935,195],zoom:1},
    }),
    widthRatio:.61,
    cue:{label:bent ? '무릎 위로' : '다리 위로',phase:.5},
    info:[
      part+' 고리를 위아래로 끌어 다리를 움직이세요. 손은 철봉에 고정됩니다.',
      '상체와 골반이 함께 기울어지는 한 경로입니다. 허리뼈는 따로 굽히지 않습니다.',
      latInfo,
    ],
    addSurfaces:addLats,
    control:heightControl(height,part+'을 위아래로 끌어 높이 조절'),
    bind(meshes) {
      const rig = hang(meshes);
      const legs = bindRaisedLegs(meshes,bent);
      // No elbow motion. Bake the grip and upper-body surfaces once.
      rig.suspend(arms,0);
      const {origin,rotation} = rig.placement;
      const offset = new Vector3();
      let pose = raisedLegs(0,bent);
      return {
        ...rig,
        apply(phase) {
          const progress = cycle(phase);
          pose = legs(progress);
          rotation.setFromAxisAngle(lateral,angle(progress));
          origin.copy(rig.decoration.position).addScaledVector(offset.copy(arms.bar).applyQuaternion(rotation),-1000);
        },
        anchor(view) {
          const joint = point(pose).clone();
          joint.x *= Math.tanh(view.x*6);
          return joint;
        },
        orientation:mesh=>legOrientation(mesh,pose) ?? rig.orientation(mesh),
      };
    },
  };
}
