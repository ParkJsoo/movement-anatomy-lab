import { Group, Quaternion, Vector3, type Mesh } from 'three';
import { bindFit } from './bindFit';
import { benchFit } from './muscleFits';
import { barbell } from './barbell';
import { bindBarGrip } from './barGrip';
import { benchArms, type BenchArm } from './benchArms';
import { bindBenchMuscles } from './benchMuscles';
import { barControl, cycle, phaseAt } from './cycle';
import { flatBench } from './flatBench';
import { rad, setLegSupport } from './standingRig';
import type { MotionDefinition } from './types';

// +Z on the atlas points up from the pad. The arms and muscle bindings
// stay in atlas coordinates, including while zooming or following a bone.
const rotation = new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-Math.PI/2);
const origin = new Vector3(0,434.4,970);
const stagePoint = (point:Vector3)=>point.clone().applyQuaternion(rotation).multiplyScalar(1000).add(origin);

function segment({userData:{area,label}}:Mesh):keyof BenchArm|undefined {
  if (label==='어깨뼈') return 'scapula';
  if (label==='빗장뼈') return 'clavicle';
  if (area==='upper-arm') return 'upper';
  if (area==='wrist-hand') return 'hand';
  if (label==='자뼈') return 'ulna';
  if (label==='노뼈') return 'radius';
}

const girdle = ['어깨뼈','빗장뼈'];
const benchPress = {
  durationMs:4200,
  landmark:{
    labels:girdle,side:'right',solidAreas:['upper-arm','elbow','forearm','wrist-hand'],
    note:'흉곽은 고정하고 어깨뼈는 움직이는 모형입니다.',
  },
  muscleFit:{id:'FJ1487M',phase:phaseAt(416/512,0)},
  initialFocus:()=>({
    center:[0,600,0],span:1840,
    camera:{position:[2050,2070,2940],target:[0,600,0],zoom:1},
  }),
  widthRatio:1.05,
  cue:{label:'가슴 앞',phase:.5},
  info:[
    '플랫 벤치에서 양손으로 바벨을 잡은 자세입니다. 봉 가운데 고리를 위아래로 끌거나 고리에 초점을 두고 방향키로 높이를 바꿔 보세요.',
    '이 모형은 흉곽을 벤치에 고정하고 어깨뼈의 움직임을 허용합니다. 구조 찾기에서 어깨뼈나 빗장뼈를 고르면 팔과 바벨을 함께 볼 수 있습니다.',
  ],
  control:barControl(depth=>benchArms(depth).bar.z),
  bind(meshes) {
    const foot = setLegSupport(meshes,13*rad,97*rad,7.5*rad,Math.PI/2);
    const support = flatBench(stagePoint(foot));
    const equipment = barbell(173);
    const decoration = new Group();
    decoration.add(support.bench,equipment.bar);
    bindBarGrip(meshes);
    const muscles = bindBenchMuscles(meshes);
    const fit = bindFit(meshes,benchFit);
    const bones = meshes.flatMap(mesh=>{
      const joint = mesh.userData.layer==='bone' && segment(mesh);
      if (!joint) return [];
      mesh.matrixAutoUpdate = false;
      return [{mesh,joint}];
    });
    let pose = benchArms(0);
    const arm = (mesh:Mesh)=>mesh.userData.side==='left' ? pose.left : pose.right;
    return {
      placement:{origin,rotation},
      decoration,hideEquipmentOnFollow:true,
      apply(phase,_alternate=false,original=false) {
        const depth = cycle(phase);
        pose = benchArms(depth);
        for (const {mesh,joint} of bones) {
          mesh.matrix.copy(arm(mesh)[joint]);
          mesh.matrixWorldNeedsUpdate = true;
        }
        muscles(pose,depth,false,original ? undefined : fit.radii);
        if (!original) fit.apply(pose,depth);
        equipment.bar.position.copy(stagePoint(pose.bar));
      },
      anchor:()=>pose.bar.clone(),
      followContext({userData:{label,side}}) {
        if (!girdle.includes(label)) return;
        const sign = side==='right' ? -1 : 1;
        return {
          center:new Vector3(sign*.022,1.25,.248),span:920,
          direction:new Vector3(sign*.33,1.12,1.44),
        };
      },
      followDirection({userData:{area,side}}) {
        // From overhead the straight arm is viewed end-on. Start across
        // the plane of flexion, keeping the whole upper arm in profile.
        if (['upper-arm','elbow','forearm','wrist-hand'].includes(area)) {
          return new Vector3(side==='right' ? -.47 : .47,1,.13);
        }
      },
      orientation(mesh) {
        if (mesh.userData.layer!=='muscle' || mesh.userData.area!=='upper-arm') return;
        return new Quaternion().setFromRotationMatrix(arm(mesh).upper);
      },
      dispose() { support.dispose(); equipment.dispose(); },
    };
  },
} satisfies MotionDefinition;

export default benchPress;
