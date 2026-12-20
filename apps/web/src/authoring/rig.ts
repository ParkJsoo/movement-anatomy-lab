import { bindPatch, type Patch } from './patch';
import { Group, Mesh } from 'three';
import { armAxes, armIds, type Radii } from '../anatomy/fullBody/armProfiles';
import { bindBenchMuscles } from '../anatomy/fullBody/benchMuscles';
import { bindPullMuscles } from '../anatomy/fullBody/pullMuscles';
import { benchArms } from '../anatomy/fullBody/benchArms';
import { pullArms } from '../anatomy/fullBody/pullArms';
import bench from '../anatomy/fullBody/benchPress';
import pull from '../anatomy/fullBody/pullUp';
import { cycle } from '../anatomy/fullBody/cycle';

export const exercises = {'pull-up':pull,'bench-press':bench};
export type Exercise = keyof typeof exercises;
export const sides = ['left','right'] as const;
export type Side = typeof sides[number];

export function targets(meshes:Mesh[]) {
  return armIds.map(id=>{
    const pair = sides.map(side=>{
      const name = side==='left' ? id+'M' : id;
      const matches = meshes.filter(m=>m.name===name);
      const meta = matches[0]?.userData;
      if (matches.length!==1 || meta.side!==side || meta.layer!=='muscle' || meta.label!==armAxes[id][0])
        throw Error('Check atlas pair '+name);
      return matches[0];
    });
    return {id,pair};
  });
}

export function bindTargets(exercise:Exercise,meshes:Mesh[],radii:Radii) {
  if (exercise==='pull-up') {
    const apply = bindPullMuscles(meshes,false,radii);
    return (depth:number)=>apply(pullArms(depth),depth);
  }
  const apply = bindBenchMuscles(meshes,radii);
  return (depth:number)=>apply(benchArms(depth),depth);
}

// Keep the original rig for every guide and neighbouring surface. Only the
// 42 target surfaces can receive new coefficients, always from fresh rest data.
export function rig(exercise:Exercise,atlas:Mesh[],radii?:Radii,patches:Patch[]=[]) {
  const meshes = atlas.map(m=>{
    const copy = m.clone();
    copy.geometry = m.geometry.clone();
    return copy;
  });
  if (exercise==='pull-up') {
    const group = new Group();
    pull.addSurfaces!(group);
    group.traverse(m=>{ if (m instanceof Mesh) meshes.push(m); });
  }
  const parts = targets(meshes).flatMap(t=>t.pair);
  const motion = exercises[exercise].bind(meshes.filter(m=>!radii || !parts.includes(m)));
  const update = radii && bindTargets(exercise,parts,radii);
  const corrections=patches.map(p=>{
    const target=parts.find(m=>m.name===p.id)!;
    const upper=meshes.find(m=>m.userData.label==='위팔뼈' && m.userData.side===target.userData.side)!;
    return {apply:bindPatch(target,p),upper};
  });
  return {meshes,parts,dispose:()=>motion.dispose?.(),apply(phase:number) {
    motion.apply(phase);
    const depth=cycle(phase);
    update?.(depth);
    for (const {apply,upper} of corrections) apply(depth,upper.matrix);
  }};
}
