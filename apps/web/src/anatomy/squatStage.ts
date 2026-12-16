import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Group, type OrthographicCamera, type Scene } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { bindSquat, squatPose, squatTravel } from './squatRig';

export interface SquatFrame {
  depth:number;
  follow:string|null;
  handle:{current:HTMLButtonElement|null};
  opacity:number;
  reveal:boolean;
  solo:boolean;
}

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

export function squatStage(scene:Scene, model:Group, meshes:Mesh[], camera:OrthographicCamera, controls:OrbitControls) {
  const shadow = ground();
  scene.add(shadow);
  const apply = bindSquat(meshes);
  let depth = -1;
  let pose = squatPose(0);
  let hip = new Vector3();
  let reference:number|undefined;
  const top = squatPose(0).pelvis.y*1000;
  let last:string|null = null;
  const tracked = new Vector3();
  return {
    update(frame:SquatFrame) {
      shadow.visible = !frame.solo;
      if (reference!==undefined) {
        model.rotation.x = 0;
        model.position.set(0,0,0);
      }
      if (frame.depth!==depth) {
        pose = apply(frame.depth);
        hip = pose.pelvis.clone().multiplyScalar(1000);
        depth = frame.depth;
        scene.updateMatrixWorld();
      }
      const target = frame.follow && meshes.find(m=>m.name===frame.follow);
      if (!frame.solo || !target || last!==frame.follow) reference = undefined;
      if (target) {
        const sphere = target.geometry.boundingSphere!;
        const center = target.localToWorld(sphere.center.clone());
        const {area,layer} = target.userData;
        if (frame.solo && layer==='muscle' && (area==='thigh' || area==='hip')) {
          // Remove the rotation shared with the femur or pelvis around the
          // moving centre. Keep the entry angle and the user's camera orbit.
          const angle = area==='thigh' ? pose.thigh : pose.trunk;
          reference ??= angle;
          model.rotation.x = reference-angle;
          model.position.copy(center).sub(center.clone().applyQuaternion(model.quaternion));
        }
        // Follow displacement only. Preserve the user's orbit, pan and zoom.
        const delta = center.clone().sub(last===frame.follow ? tracked : controls.target);
        if (last!==frame.follow) {
          const span = Math.min(camera.top-camera.bottom,camera.right-camera.left);
          camera.zoom = Math.min(7, span/Math.max(300,sphere.radius*2550));
          const {label,side} = target.userData;
          const back = /볼기근|오금근|장딴지|가자미근|아킬레스건|반막근|반힘줄근|넙다리두갈래근|등세모근/.test(label) || area.endsWith('-back');
          const lateral = label==='가쪽넓은근' ? 2.5 : .63;
          const direction = new Vector3(side==='right'?-lateral:side==='left'?lateral:0,.15,back?-1:1);
          camera.position.copy(controls.target).addScaledVector(direction.normalize(),3400);
          camera.updateProjectionMatrix();
        }
        controls.target.add(delta);
        camera.position.add(delta);
        tracked.copy(center);
        controls.update();
      }
      last = frame.follow;
    },
    place(frame:SquatFrame,w:number,h:number) {
      const button = frame.handle.current;
      if (!button) return;
      const pixel = hip.clone();
      pixel.x *= Math.tanh((camera.position.x-controls.target.x)/600);
      pixel.project(camera);
      let x = w*(pixel.x+1)*.5, y = h*(1-pixel.y)*.5;
      let travel = squatTravel*1000*h*camera.zoom/(camera.top-camera.bottom);
      // In a close-up or a top view, the projected hip can be outside the
      // viewport or even travel upwards. Keep a vertical control at the edge.
      const outside = x<22 || x>w-22 || y<22 || y>h-22;
      if (outside || frame.follow || camera.zoom>1 || Math.abs(camera.matrixWorld.elements[5])<.96) {
        travel = Math.min(220,h*.42);
        x = 32;
        y = h*.5 + ((top-hip.y)/(1000*squatTravel)-.5)*travel;
      }
      button.style.left = x+'px';
      button.style.top = y+'px';
      button.style.visibility = x<22 || x>w-22 || y<22 || y>h-22 ? 'hidden':'visible';
      button.dataset.travel = String(travel);
    },
    dispose() { shadow.geometry.dispose(); shadow.material.dispose(); },
  };
}
