import { readFileSync } from 'node:fs';
import { Group, Matrix4, Mesh, OrthographicCamera, Scene, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { expect, it, vi } from 'vitest';
import { validCamera } from '../atlas';
import { motions } from '../motions';
import { bindSurface } from './bindSurface';
import { motionStage } from './stage';
import type { MotionDefinition } from './types';

async function atlas(def?:MotionDefinition) {
  const model = new Group(), meshes:Mesh[] = [];
  model.scale.setScalar(1000);
  for (const file of ['body','body-extra']) {
    const bytes = new Uint8Array(readFileSync('public/anatomy/'+file+'.glb'));
    const {scene} = await new GLTFLoader().parseAsync(bytes.buffer,'');
    scene.traverse(m=>{ if (m instanceof Mesh) meshes.push(m); });
    model.add(scene);
  }
  def?.addSurfaces?.(model);
  for (const child of model.children) if (child instanceof Mesh) meshes.push(child);
  return {model,meshes};
}

it('운동 ID를 중복 등록하지 않는다',()=>{
  expect(new Set(motions.map(m=>m.id)).size).toBe(motions.length);
});

it.each(motions)('$id 등록 정보, 조작 범위와 실제 모델의 반복 경계가 유효하다',async entry=>{
  expect(entry.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  expect(entry.areas.length).toBeGreaterThan(0);
  const {default:def} = await entry.load();
  const focus = def.initialFocus();
  if (focus.camera) expect(validCamera(focus.camera)).toBe(true);
  const positive = (n:number)=>Number.isFinite(n) && n>0;
  expect([focus.span,def.widthRatio,def.durationMs].every(positive)).toBe(true);
  const unit = (n:number)=>n>=0 && n<=1;
  if (def.cue) expect(unit(def.cue.phase)).toBe(true);
  const {meshes} = await atlas(def);
  expect(entry.structures.length).toBeGreaterThan(0);
  expect(new Set(entry.structures).size).toBe(entry.structures.length);
  const roots = new Set(meshes.map(mesh=>mesh.userData.label.split(' ')[0]));
  for (const name of entry.structures) expect(roots.has(name),name).toBe(true);
  for (const {id,...metadata} of entry.additionalStructures ?? [])
    expect(meshes.find(mesh=>mesh.name===id)?.userData).toMatchObject(metadata);
  for (const id of entry.boneView?.muscles ?? [])
    expect(meshes.some(mesh=>mesh.name===id && mesh.userData.layer==='muscle'),id).toBe(true);
  const rig = def.bind(meshes);
  rig.apply(0);
  const start = meshes.map(m=>({matrix:m.matrix.clone(),vertices:m.geometry.getAttribute('position').array.slice()}));
  let moved = false;
  for (const phase of [.25,.5,.75,1]) {
    rig.apply(phase);
    if (def.control) {
      const control = def.control;
      expect(positive(control.travel)).toBe(true);
      expect([control.drag(phase,2),control.drag(phase,-2),control.step(phase,1),
        control.step(phase,-1),control.toggle(phase)].every(unit)).toBe(true);
      expect(rig.anchor!(new Vector3(0,0,1)).toArray().every(Number.isFinite)).toBe(true);
    }
    for (const [i,m] of meshes.entries()) {
      const pos = m.geometry.getAttribute('position').array;
      expect(m.matrix.elements.every(Number.isFinite) && pos.every(Number.isFinite)).toBe(true);
      const changed = !m.matrix.equals(start[i].matrix) || pos.some((v,j)=>v!==start[i].vertices[j]);
      if (phase===1) expect(changed,m.name).toBe(false);
      else moved ||= changed;
    }
  }
  expect(moved).toBe(true);
  rig.dispose?.();
});

// Test-only asymmetric wrist path. It exercises a different joint, axis,
// timing and control without advertising a second anatomical movement.
it('오른팔 가로 조작을 같은 장면에 연결해 반대편과 양발을 고정하고 자원을 해제한다',async()=>{
  const {model,meshes} = await atlas();
  const scene = new Scene();
  scene.add(model);
  const dispose = vi.fn();
  const elbow = new Vector3(-.211,1.042,.072);
  const wrist = new Vector3(-.255,.81,.10);
  const decoration = new Group();
  const arm:MotionDefinition = {
    initialFocus:()=>({center:[0,810,100],span:2000}),widthRatio:.5,durationMs:1800,
    cue:{label:'끝',phase:.3},info:[],
    control:{axis:'x',part:'손목',label:'손목 이동',travel:.2,drag:(p,d)=>p+d,step:(p,d)=>p+d*.1,toggle:()=>.3},
    bind(parts) {
      const start = new Matrix4();
      const bindings = parts.filter(({userData:p})=>p.side==='right' && ['forearm','wrist-hand'].includes(p.area))
        .map(m=>bindSurface(m,{rigid:true,sample:()=>({start})}));
      return {
        decoration,dispose,
        apply(phase) {
          const angle = phase<=.3 ? phase/.3 : (1-phase)/.7;
          start.makeRotationZ(angle);
          start.setPosition(elbow.clone().sub(elbow.clone().applyMatrix4(start)));
          bindings.forEach(update=>update());
        },
        anchor:()=>wrist.clone().applyMatrix4(start),
      };
    },
  };
  const camera = new OrthographicCamera(-1000,1000,1000,-1000,1,9000);
  const controls = new OrbitControls(camera,document.createElement('canvas'));
  controls.target.set(0,810,100);
  camera.position.set(0,810,3500);
  controls.update();
  camera.updateMatrixWorld();
  const button = document.createElement('button');
  document.createElement('div').append(button);
  const stage = motionStage(arm,scene,model,meshes,camera,controls);
  const pose = (phase:number)=>{
    const frame = {definition:arm,label:'테스트',phase,follow:null,handle:{current:button},overlays:[],solo:false,opacity:1,reveal:false};
    stage.update(frame);
    stage.place(frame,1000,1000);
    return parseFloat(button.style.left);
  };
  const start = pose(0);
  expect(pose(.3)).toBeGreaterThan(start+80);
  expect(button.dataset.travel).toBe('100');
  const right = meshes.find(m=>m.userData.side==='right' && m.userData.label==='노뼈')!;
  expect(elbow.clone().applyMatrix4(right.matrix).distanceTo(elbow)).toBeLessThan(1e-8);
  expect(right.matrix.equals(new Matrix4())).toBe(false);
  const fixed = meshes.filter(m=>m.userData.side==='left' || m.userData.area==='ankle-foot');
  expect(fixed.every(m=>m.matrix.equals(new Matrix4()))).toBe(true);
  expect(pose(1)).toBe(start);
  stage.dispose();
  expect(scene.children).not.toContain(decoration);
  expect(dispose).toHaveBeenCalledOnce();
  controls.dispose();
});

it.each(['pull-up','scapular-pull-up'])('%s에서 정지한 채 비교를 전환해도 개별 장면의 뼈와 근육을 재현한다',async id=>{
  const {default:def} = await motions.find(m=>m.id===id)!.load();
  const other = def.comparison!;
  const {default:peer} = await motions.find(m=>m.id===other.id)!.load();
  expect(peer.comparison?.id).toBe(id);
  expect(other.durationMs).toBe(peer.durationMs);
  expect(other.control.travel).toBe(peer.control?.travel);
  const {model,meshes} = await atlas(def);
  const scene = new Scene();
  scene.add(model);
  const camera = new OrthographicCamera(-1300,1300,1300,-1300,1,9000);
  const controls = new OrbitControls(camera,document.createElement('canvas'));
  camera.position.set(1200,800,-3000);
  camera.zoom = 1.5;
  const stage = motionStage(def,scene,model,meshes,camera,controls);
  const reference = await atlas(peer);
  const rig = peer.bind(reference.meshes);
  const sample = (phase:number,alternate:boolean)=>{
    stage.update({definition:def,label:id,phase,alternate,follow:null,solo:false,handle:{current:null},
      overlays:[],opacity:1,reveal:false});
  };
  for (const phase of [.5,.25,.75,1,0]) {
    sample(phase,false);
    const origin = model.position.clone();
    sample(phase,true);
    rig.apply(phase);
    expect(model.position.equals(rig.placement!.origin)).toBe(true);
    if (phase===.5) expect(origin.distanceTo(model.position)).toBeGreaterThan(400);
    const mismatch = meshes.find((mesh,i)=>{
      const expected = reference.meshes[i];
      const points = expected.geometry.getAttribute('position').array;
      return !mesh.matrix.equals(expected.matrix) ||
        mesh.geometry.getAttribute('position').array.some((n,j)=>n!==points[j]);
    });
    expect(mismatch?.name).toBeUndefined();
    sample(phase,false);
    expect(model.position.equals(origin)).toBe(true);
    expect(camera.position.toArray()).toEqual([1200,800,-3000]);
    expect(camera.zoom).toBe(1.5);
  }
  rig.dispose?.();
  stage.dispose();
  controls.dispose();
});
