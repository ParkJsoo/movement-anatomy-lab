import { bindPatch, type Patch } from './patch';
import { Group, Mesh } from 'three';
import { armAxes, armIds, type Radii } from '../anatomy/fullBody/armProfiles';
import { benchRadii, bindBenchMuscles } from '../anatomy/fullBody/benchMuscles';
import { bindPullMuscles, pullRadii, straightTop } from '../anatomy/fullBody/pullMuscles';
import { benchArms, type ArmPose } from '../anatomy/fullBody/benchArms';
import { pullArms } from '../anatomy/fullBody/pullArms';
import bench from '../anatomy/fullBody/benchPress';
import pull from '../anatomy/fullBody/pullUp';
import { cycle } from '../anatomy/fullBody/cycle';
import scapular from '../anatomy/fullBody/scapularPullUp';
import type { MotionDefinition } from '../anatomy/fullBody/types';
import { hangingTriceps, probes } from './links';

const hangingLinks:typeof probes={...probes,FJ1479:[hangingTriceps,probes.FJ1479[1]]};
const scapularRadii={} as Radii;
for (const id of armIds) {
  const start=pullRadii[id][0], end=straightTop[armAxes[id][0]]??start;
  scapularRadii[id]=[start,end,(start+end)/2];
}

type Definition={
  motion:MotionDefinition; label:string; hint:string; button:string;
  current:Radii; links:typeof probes;
  arms:(depth:number)=>Record<Side,ArmPose>;
  bind:(meshes:Mesh[],radii:Radii)=>(depth:number)=>void;
};
function hanging(straight:boolean) {
  const arms=(depth:number)=>pullArms(depth,straight);
  return {arms,links:hangingLinks,bind(meshes:Mesh[],radii:Radii) {
    const update=bindPullMuscles(meshes,straight,radii);
    return (depth:number)=>update(arms(depth),depth);
  }};
}
export const exercises = {
  'pull-up':{...hanging(false),motion:pull,current:pullRadii,button:'pull',
    label:'풀업',hint:'매달림 0% → 턱이 봉 위로 100%'},
  'bench-press':{motion:bench,current:benchRadii,links:probes,arms:benchArms,button:'bench',
    label:'벤치프레스',hint:'팔 펴기 0% → 가슴 앞 100%',bind(meshes,radii) {
      const update=bindBenchMuscles(meshes,radii);
      return (depth:number)=>update(benchArms(depth),depth);
    }},
  'scapular-pull-up':{...hanging(true),motion:scapular,current:scapularRadii,button:'scapular',
    label:'견갑 풀업',hint:'매달림 0% → 팔을 펴고 어깨 내리기 100%'},
} satisfies Record<string,Definition>;
export type Exercise = keyof typeof exercises;
export function selectExercises(args:string[]):Exercise[] {
  if (!args.length) return ['pull-up','bench-press'];
  if (args.some(id=>!Object.hasOwn(exercises,id))) throw Error('Expected '+Object.keys(exercises).join(', '));
  return [...new Set(args)] as Exercise[];
}

export function batchOptions(args:string[]) {
  const selected = selectExercises(args.filter(arg=>arg!=='--review-html'));
  return {selected,reviewHtml:args.includes('--review-html')};
}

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
  return exercises[exercise].bind(meshes,radii);
}

// Keep the original rig for every guide and neighbouring surface. Only the
// 42 target surfaces can receive new coefficients, always from fresh rest data.
export function rig(exercise:Exercise,atlas:Mesh[],radii?:Radii,patches:Patch[]=[]) {
  const meshes = atlas.map(m=>{
    const copy = m.clone();
    copy.geometry = m.geometry.clone();
    return copy;
  });
  const definition:MotionDefinition=exercises[exercise].motion;
  if (definition.addSurfaces) {
    const group = new Group();
    definition.addSurfaces(group);
    group.traverse(m=>{ if (m instanceof Mesh) meshes.push(m); });
  }
  const parts = targets(meshes).flatMap(t=>t.pair);
  const motion = definition.bind(meshes.filter(m=>!radii || !parts.includes(m)));
  const update = radii && bindTargets(exercise,parts,radii);
  const corrections=patches.map(p=>{
    const target=parts.find(m=>m.name===p.id)!;
    const upper=meshes.find(m=>m.userData.label==='위팔뼈' && m.userData.side===target.userData.side)!;
    return {apply:bindPatch(target,p),upper};
  });
  return {meshes,parts,dispose:()=>motion.dispose?.(),apply(phase:number) {
    // The optimizer measures the uncorrected baseline and owns every trial offset.
    motion.apply(phase,false,true);
    const depth=cycle(phase);
    update?.(depth);
    for (const {apply,upper} of corrections) apply(depth,upper.matrix);
  }};
}
