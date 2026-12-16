import { Color, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { bindSquat, dragDepth, squatDepth, squatTravel } from '../squatRig';
import type { MotionDefinition } from './types';

// Soft contact beneath each fixed foot. No shadow maps or external textures.
function ground() {
  const shadow = new Mesh(new PlaneGeometry(1100,1150),new ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{ink:{value:new Color(0x31594c)}},
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      uniform vec3 ink;
      void main(){
        vec2 d=vec2(abs(p.x)-141.,p.y);
        float a=.22*exp(-dot(d*d,vec2(.00042,.00009)))+.11*exp(-dot(p,p)*.000012);
        gl_FragColor=vec4(ink,a);
        #include <colorspace_fragment>
      }`,
  }));
  shadow.rotation.x=-Math.PI/2;
  shadow.position.set(0,-75,129);
  return shadow;
}

// Invert the easing on the same leg of the movement.
function phaseAt(depth:number, phase:number) {
  const t = Math.acos(1-2*Math.max(0,Math.min(depth,1)))/(2*Math.PI);
  return phase>.5 ? 1-t : t;
}

const axis = new Vector3(1,0,0);
const squat = {
  durationMs:4000,
  initialFocus:()=>({
    center:[0,765,299], span:1860,
    camera:{position:[2860,1140,2136],target:[0,765,299],zoom:1},
  }),
  widthRatio:.66,
  cue:{label:'최저점',phase:.5},
  info:[
    '골반 고리를 위아래로 끌거나 고리에 초점을 두고 위아래 방향키로 자세를 바꾸세요. 골반이 보이지 않을 때는 아래 재생 막대를 끌어 보세요.',
    '허벅지와 엉덩이 근육을 고르고 ‘선택만 보기’를 누르면 뼈가 돌아가는 만큼 시점을 맞춰 근육 모양을 비교할 수 있습니다.',
  ],
  control:{
    axis:'y',
    label:'골반을 위아래로 끌어 스쿼트 깊이 조절',
    travel:squatTravel,
    drag:(phase,delta)=>phaseAt(dragDepth(squatDepth(phase),delta),phase),
    step:(phase,direction)=>phaseAt(squatDepth(phase)+direction*.05,phase),
    toggle:phase=>squatDepth(phase)>.5 ? 0 : .5,
  },
  bind(meshes) {
    const apply = bindSquat(meshes);
    const shadow = ground();
    let pose:ReturnType<typeof apply>;
    return {
      apply(phase) { pose = apply(squatDepth(phase)); },
      anchor(view:Vector3) {
        const point = pose.pelvis.clone();
        point.x *= Math.tanh(view.x*6);
        return point;
      },
      orientation({userData:{area,layer}}) {
        if (layer!=='muscle' || (area!=='hip' && area!=='thigh')) return;
        return new Quaternion().setFromAxisAngle(axis,area==='thigh' ? pose.thigh : pose.trunk);
      },
      decoration:shadow,
      dispose() { shadow.geometry.dispose(); shadow.material.dispose(); },
    };
  },
} satisfies MotionDefinition;

export default squat;
