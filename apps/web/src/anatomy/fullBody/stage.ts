import { Vector3, type Quaternion, type Mesh, type Group, type OrthographicCamera, type Scene } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { MotionDefinition } from './types';

export interface MotionFrame {
  definition:MotionDefinition;
  label:string;
  phase:number;
  follow:string|null;
  handle:{current:HTMLButtonElement|null};
  overlays:{current:HTMLElement|null}[];
  opacity:number;
  reveal:boolean;
  solo:boolean;
}

export function motionStage(definition:MotionDefinition, scene:Scene, model:Group, meshes:Mesh[],
  camera:OrthographicCamera, controls:OrbitControls) {
  const rig = definition.bind(meshes);
  const {decoration} = rig;
  if (decoration) scene.add(decoration);
  const targets = new Map(meshes.map(mesh=>[mesh.name,mesh]));
  let phase = -1;
  let reference:Quaternion|undefined;
  let last:string|null = null;
  const tracked = new Vector3();
  return {
    update(frame:MotionFrame) {
      if (decoration) decoration.visible = !frame.solo;
      if (reference) {
        model.quaternion.identity();
        model.position.set(0,0,0);
      }
      if (frame.phase!==phase) {
        rig.apply(frame.phase);
        phase = frame.phase;
        scene.updateMatrixWorld();
      }
      const target = frame.follow && targets.get(frame.follow);
      if (!frame.solo || !target || last!==frame.follow) reference = undefined;
      if (target) {
        const sphere = target.geometry.boundingSphere!;
        const center = target.localToWorld(sphere.center.clone());
        const {area} = target.userData;
        const orientation = frame.solo && rig.orientation?.(target);
        if (orientation) {
          // Preserve the entry orientation about the moving centre without
          // undoing the user's own camera orbit.
          reference ??= orientation.clone();
          model.quaternion.copy(reference).multiply(orientation.clone().invert());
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
    place(frame:MotionFrame,w:number,h:number,notice:HTMLElement|null=null) {
      const button = frame.handle.current;
      if (!button || !definition.control || !rig.anchor) return;
      const view = camera.position.clone().sub(controls.target).normalize();
      const pixel = model.localToWorld(rig.anchor(view).clone()).project(camera);
      // Keep the full touch target on the anchor. The timeline stays available
      // when the anchor leaves the view or another control covers it.
      const radius = button.offsetWidth/2;
      const x = Math.max(radius,Math.min(w-radius,w*(pixel.x+1)*.5));
      const y = Math.max(radius,Math.min(h-radius,h*(1-pixel.y)*.5));
      const stage = button.parentElement!.getBoundingClientRect();
      const overlaps = (current:HTMLElement|null)=>{
        if (!current) return false;
        const rect = current.getBoundingClientRect();
        return stage.left+x+radius>rect.left && stage.left+x-radius<rect.right &&
          stage.top+y+radius>rect.top && stage.top+y-radius<rect.bottom;
      };
      const covered = overlaps(notice) || frame.overlays.some(ref=>overlaps(ref.current));
      button.style.left = x+'px';
      button.style.top = y+'px';
      const outside = Math.abs(pixel.x)>1 || Math.abs(pixel.y)>1;
      button.style.visibility = frame.solo || outside || covered ? 'hidden' : 'visible';
      // Bound the gesture length independently of the projected position.
      const travel = definition.control.travel*1000*h*camera.zoom/(camera.top-camera.bottom);
      button.dataset.travel = String(Math.min(travel,(definition.control.axis==='x' ? w : h)*.42));
    },
    dispose() {
      if (decoration) scene.remove(decoration);
      rig.dispose?.();
    },
  };
}
