// @vitest-environment node
import { Group, type Mesh } from 'three';
import { expect, it } from 'vitest';
import files from '../../../static-files.json';
import { include } from '../../authoring/audit';
import { exercises, rig, type Exercise } from '../../authoring/rig';
import { armIds } from './armProfiles';
import { phaseAt } from './cycle';
import { benchFit, pullFit, scapularFit } from './muscleFits';
import { atlasMeshes } from './rigChecks';
import type { MotionDefinition } from './types';

const fits = {'pull-up':pullFit,'scapular-pull-up':scapularFit,'bench-press':benchFit};
const samples = {
  'pull-up':{id:'FJ1478',phase:phaseAt(448/512,0)},
  'scapular-pull-up':{id:'FJ1468',phase:phaseAt(334/512,0)},
  'bench-press':{id:'FJ1487M',phase:phaseAt(416/512,0)},
};
const bytes = (mesh:Mesh)=>Buffer.from(mesh.geometry.attributes.position.array.buffer);

it('보정값은 검수한 원본 메시의 정점 순서에만 대응한다',()=>{
  expect(files['anatomy/body.glb']).toBe('a90e698eea2aa06e54c7488b690e5758df602885cb8743f5e8069ccc32b3e20f');
  expect(files['anatomy/body-extra.glb']).toBe('0e520b4250df8a1a7b98b63e2aa6ff6c89a531bb63cba788b6e320c7259155a8');
});

it.each(Object.keys(fits) as Exercise[])('%s 전신 재생은 검수한 좌우 42개 표면을 기본으로 사용하고 전환 시 원래 형태를 복원한다',async id=>{
  const atlas = (await atlasMeshes()).filter(include);
  const definition:MotionDefinition = exercises[id].motion;
  const model = new Group();
  definition.addSurfaces?.(model);
  const meshes = atlas.map(mesh=>{
    const copy = mesh.clone();
    copy.geometry = mesh.geometry.clone();
    return copy;
  });
  meshes.push(...model.children as Mesh[]);
  const parts = new Map(meshes.map(m=>[m.name,m]));
  const playback = definition.bind(meshes);
  for (const alternate of definition.comparison ? [false,true,false] : [false]) {
    const current = alternate ? definition.comparison!.id as Exercise : id;
    const fit = fits[current];
    expect(Object.keys(fit.radii)).toEqual(armIds);
    const ref = rig(current,atlas,fit.radii,fit.patches);
    const base = rig(current,atlas,exercises[current].current);
    expect(ref.parts.length).toBe(42);
    const example = samples[current];
    const peak = fit.patches.find(p=>p.sweep)!.start;
    const phase = phaseAt(peak,0);
    for (const t of [0,phase,.25,.5,1-phase,1]) {
      ref.apply(t);
      playback.apply(t,alternate);
      for (const m of ref.parts) expect(bytes(parts.get(m.name)!).equals(bytes(m)),m.name).toBe(true);
    }
    base.apply(example.phase);
    ref.apply(example.phase);
    const exampleSurface = (model:typeof ref)=>model.parts.find(m=>m.name===example.id)!;
    expect(bytes(exampleSurface(ref)).equals(bytes(exampleSurface(base)))).toBe(false);
    base.apply(phase);
    playback.apply(phase,alternate,true);
    for (const m of base.parts) expect(bytes(parts.get(m.name)!).equals(bytes(m)),m.name).toBe(true);
    playback.apply(phase,alternate);
    expect(base.parts.some(m=>!bytes(parts.get(m.name)!).equals(bytes(m)))).toBe(true);
    ref.dispose();
    base.dispose();
  }
  playback.dispose?.();
},30000);
