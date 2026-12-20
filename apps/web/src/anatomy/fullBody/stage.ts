import { Vector3, type Quaternion, type Mesh, type Group, type OrthographicCamera, type Scene } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { MotionDefinition, MotionFocus } from './types';

export interface MotionFrame {
  definition:MotionDefinition;
  label:string;
  phase:number;
  alternate?:boolean;
  original?:boolean;
  refocus?:number;
  torso?:MotionFocus;
  follow:string|null;
  handle:{current:HTMLButtonElement|null};
  overlays:{current:HTMLElement|null}[];
  opacity:number;
  reveal:boolean;
  solo:boolean;
  highlighted?:readonly string[];
}

export function motionStage(definition:MotionDefinition, scene:Scene, model:Group, meshes:Mesh[],
  camera:OrthographicCamera, controls:OrbitControls) {
  const rig = definition.bind(meshes);
  const {decoration,placement} = rig;
  const origin = placement?.origin ?? model.position.clone();
  const rotation = placement?.rotation ?? model.quaternion.clone();
  const inverse = rotation.clone().invert();
  function restorePlacement() {
    inverse.copy(rotation).invert();
    model.position.copy(origin);
    model.quaternion.copy(rotation);
  }
  restorePlacement();
  if (decoration) scene.add(decoration);
  const targets = new Map(meshes.map(mesh=>[mesh.name,mesh]));
  let phase = -1, alternate = false, original = false;
  let reference:Quaternion|undefined;
  let last:string|null = null;
  let refocus = 0;
  const tracked = new Vector3();
  let torso:MotionFocus|undefined;
  const previousOrigin = new Vector3();
  return {
    update(frame:MotionFrame) {
      if (decoration) decoration.visible = !frame.solo && !(rig.hideEquipmentOnFollow && frame.follow);

      const changed = frame.phase!==phase || !!frame.alternate!==alternate || !!frame.original!==original;
      if (changed) {
        alternate = !!frame.alternate;
        original = !!frame.original;
        rig.apply(frame.phase,alternate,original);
        phase = frame.phase;
      }
      // A fixed support can move the whole model on each sample. Restore
      // its current placement before tracking or isolating a structure.
      if (placement || reference) restorePlacement();
      if (changed) scene.updateMatrixWorld();
      // A repeated example request should undo manual pan and zoom. Merely
      // toggling the fitted surface keeps the user's current camera.
      if ((frame.refocus ?? 0)!==refocus) {
        refocus = frame.refocus ?? 0;
        last = null;
      }
      const target = frame.follow && targets.get(frame.follow);
      if (!frame.solo || !target || last!==frame.follow) reference = undefined;
      // A preset starts in torso coordinates. Track translation only, so
      // orbit, manual zoom and the camera during a shape comparison are stable.
      if (frame.torso && !target) {
        if (torso!==frame.torso) previousOrigin.set(0,0,0);
        const delta=origin.clone().sub(previousOrigin);
        controls.target.add(delta);
        camera.position.add(delta);
        previousOrigin.copy(origin);
        controls.update();
      }
      torso=target ? undefined : frame.torso;
      if (target) {
        const sphere = target.geometry.boundingSphere!;
        const center = target.localToWorld(sphere.center.clone());
        const {area} = target.userData;
        const orientation = frame.solo && rig.orientation?.(target);
        if (orientation) {
          // Preserve the entry orientation about the moving centre without
          // undoing the user's own camera orbit.
          const world = rotation.clone().multiply(orientation);
          reference ??= world.clone();
          const delta = reference.clone().multiply(world.invert());
          model.quaternion.premultiply(delta);
          model.position.sub(center).applyQuaternion(delta).add(center);
        }
        // Follow displacement only. Preserve the user's orbit, pan and zoom.
        const delta = center.clone().sub(last===frame.follow ? tracked : controls.target);
        if (last!==frame.follow) {
          const span = Math.min(camera.top-camera.bottom,camera.right-camera.left);
          camera.zoom = Math.min(7, span/Math.max(300,sphere.radius*2550));
          const {label,side} = target.userData;
          const back = /볼기근|오금근|장딴지|가자미근|아킬레스건|반막근|반힘줄근|넙다리두갈래근|등세모근/.test(label) || area.endsWith('-back');
          const lateral = label==='가쪽넓은근' ? 2.5 : .63;
          const direction = rig.followDirection?.(target)?.clone() ?? new Vector3(side==='right'?-lateral:side==='left'?lateral:0,.15,back?-1:1);
          camera.position.copy(controls.target).addScaledVector(direction.applyQuaternion(rotation).normalize(),3400);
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
      const control = frame.alternate ? definition.comparison?.control : definition.control;
      if (!button || !control || !rig.anchor) return;
      const view = camera.position.clone().sub(controls.target).normalize();
      const pixel = model.localToWorld(rig.anchor(view.applyQuaternion(inverse)).clone()).project(camera);
      // Keep the same pointer target throughout a close-up, even when the
      // anatomical anchor crosses the edge of the viewport during playback.
      const docked = !!(frame.follow && control.dockOnFollow);
      button.toggleAttribute('data-docked',docked);
      const radius = button.offsetWidth/2;
      const halfHeight = button.offsetHeight/2;
      const x = docked ? radius+8 : Math.max(radius,Math.min(w-radius,w*(pixel.x+1)*.5));
      const y = docked ? h/2 : Math.max(halfHeight,Math.min(h-halfHeight,h*(1-pixel.y)*.5));
      const stage = button.parentElement!.getBoundingClientRect();
      const overlaps = (current:HTMLElement|null)=>{
        if (!current) return false;
        const rect = current.getBoundingClientRect();
        return stage.left+x+radius>rect.left && stage.left+x-radius<rect.right &&
          stage.top+y+halfHeight>rect.top && stage.top+y-halfHeight<rect.bottom;
      };
      const covered = overlaps(notice) || frame.overlays.some(ref=>overlaps(ref.current));
      button.style.left = x+'px';
      button.style.top = y+'px';
      const outside = !docked && (Math.abs(pixel.x)>1 || Math.abs(pixel.y)>1);
      button.style.visibility = frame.solo || decoration?.visible===false || outside || covered ? 'hidden' : 'visible';
      // Bound the gesture length independently of the projected position.
      const travel = control.travel*1000*h*camera.zoom/(camera.top-camera.bottom);
      button.dataset.travel = String(Math.min(travel,(control.axis==='x' ? w : h)*.42));
    },
    dispose() {
      if (decoration) scene.remove(decoration);
      rig.dispose?.();
    },
  };
}
