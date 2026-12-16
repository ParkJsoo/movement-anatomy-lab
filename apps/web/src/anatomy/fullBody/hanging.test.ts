import { Group, Mesh, Triangle, OrthographicCamera, Scene, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { expect, it } from 'vitest';
import { center } from './barGrip';
import { atlasMeshes, measureShape } from './rigChecks';
import { atSide } from './standingRig';
import { motionStage } from './stage';
import pullUp from './pullUp';
import scapular from './scapularPullUp';

it.each([['풀업',pullUp,500],['견갑 풀업',scapular,30]] as const)('%s의 봉과 양손은 고정되고 광배근이 위팔을 따라 변형된다',async(_,definition,minRise)=>{
  const meshes = await atlasMeshes();
  const model = new Group(), scene = new Scene();
  model.scale.setScalar(1000);
  scene.add(model);
  definition.addSurfaces!(model);
  const lats = model.children.filter((m):m is Mesh=>m instanceof Mesh);
  expect(lats).toHaveLength(2);
  for (const m of lats) m.geometry.computeBoundingBox();
  const measures = lats.map(measureShape);
  model.add(...meshes);
  const camera = new OrthographicCamera(-1300,1300,1300,-1300,1,9000);
  const controls = new OrbitControls(camera,document.createElement('canvas'));
  camera.position.set(1500,1050,-3000);
  const stage = motionStage(definition,scene,model,[...meshes,...lats],camera,controls);
  const bar = scene.children.find(m=>m!==model)!;
  const fixed = bar.position.clone();
  const sample = (phase:number,follow:string|null=null,solo=false)=>{
    stage.update({definition,phase,label:'풀업',follow,solo,handle:{current:null},overlays:[],opacity:1,reveal:false});
    scene.updateMatrixWorld();
  };
  sample(0);
  const start = measures.map(measure=>measure());
  for (const phase of [0,.15,.25,.4,.5,.85,1]) {
    sample(phase);
    expect(bar.position.equals(fixed)).toBe(true);
    if (phase===.5) expect(model.position.y).toBeGreaterThan(minRise);
    for (const [i,m] of lats.entries()) {
      const find = (label:string)=>meshes.find(b=>b.userData.label===label && b.userData.side===m.userData.side)!;
      const sign = m.userData.side==='left' ? 1 : -1;
      const grip = find('손배뼈').localToWorld(atSide(center,sign));
      expect(grip.distanceTo(fixed.clone().setX(sign*345))).toBeLessThan(.01);
      const {volume,widths} = measures[i]();
      expect(Math.abs(volume/start[i].volume-1)).toBeLessThan(.05);
      if (phase===.5) expect(widths).not.toEqual(start[i].widths);
      const pos = m.geometry.getAttribute('position');
      const tip = new Vector3().fromBufferAttribute(pos,pos.count-16);
      const bone = find('위팔뼈');
      const p = bone.geometry.getAttribute("position"), faces = bone.geometry.index!, v = new Vector3();
      const triangle = new Triangle();
      tip.applyMatrix4(bone.matrix.clone().invert());
      let gap = Infinity;
      for (let j=0;j<faces.count;j+=3) {
        triangle.a.fromBufferAttribute(p,faces.getX(j));
        triangle.b.fromBufferAttribute(p,faces.getX(j+1));
        triangle.c.fromBufferAttribute(p,faces.getX(j+2));
        gap = Math.min(gap,triangle.closestPointToPoint(tip,v).distanceTo(tip));
      }
      expect(gap).toBeLessThan(.003);
    }
  }
  sample(0,lats[0].name,true);
  sample(.5,lats[0].name,true);
  expect(controls.target.distanceTo(lats[0].localToWorld(lats[0].geometry.boundingSphere!.center.clone()))).toBeLessThan(.01);
  expect(bar.visible).toBe(false);
  sample(0);
  expect(bar.visible).toBe(true);
  expect(model.position.length()).toBeLessThan(.01);
  stage.dispose();
  controls.dispose();
});
