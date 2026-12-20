import type { Mesh } from 'three';
import { bindPatch } from '../../authoring/patch';
import type { ArmPose } from './armChain';
import type { MuscleFit } from './muscleFits';

// Bind once in rest space, before either pull-up has posed the shared atlas.
// Only present surfaces are bound when the optional atlas pack is unavailable.
export function bindFit(meshes:Mesh[],{radii,patches}:MuscleFit) {
  const surfaces = new Map(meshes.map(mesh=>[mesh.name,mesh]));
  const edits = patches.flatMap(patch=>{
    const mesh = surfaces.get(patch.id);
    if (!mesh) return [];
    const side = mesh.userData.side==='left' ? 'left' as const : 'right' as const;
    return [{side,move:bindPatch(mesh,patch)}];
  });
  return {radii,apply(pose:{left:ArmPose;right:ArmPose},depth:number) {
    for (const {side,move} of edits) move(depth,pose[side].upper);
  }};
}
