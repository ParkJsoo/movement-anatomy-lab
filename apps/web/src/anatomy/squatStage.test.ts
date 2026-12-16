import { BoxGeometry, Group, Mesh, OrthographicCamera, Scene, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { expect, it } from 'vitest';
import { squatStage } from './squatStage';
import { squatPose } from './squatRig';

it.each(['thigh','hip'] as const)('선택한 %s 근육은 기준 뼈의 회전만 상쇄하고 복원 시 전신 자세로 돌아간다', area=>{
  const world = new Scene(), model = new Group();
  world.add(model);
  model.scale.setScalar(1000);
  const muscle = new Mesh(new BoxGeometry(.03,.10,.02).translate(.11,area==='thigh'?.58:.80,.05));
  muscle.name = 'test';
  muscle.userData = {area,side:'left',layer:'muscle',label:area==='thigh'?'가쪽넓은근':'큰볼기근'};
  model.add(muscle);
  const camera = new OrthographicCamera(-600,600,800,-800,1,9000);
  const controls = new OrbitControls(camera,document.createElement('canvas'));
  const stage = squatStage(world, model, [muscle], camera, controls);
  const frame = {depth:.3,solo:true,follow:muscle.name,handle:{current:null},opacity:1,reveal:false};
  stage.update(frame);
  const view = camera.position.clone().sub(controls.target);
  const axis = area==='thigh' ? 'thigh' : 'trunk';
  for (const depth of [.6,1,.5,0]) {
    stage.update({...frame,depth});
    expect(model.rotation.x+squatPose(depth)[axis]).toBeCloseTo(squatPose(.3)[axis],8);
    expect(camera.position.clone().sub(controls.target).distanceTo(view)).toBeLessThan(.0001);
    const center = muscle.localToWorld(muscle.geometry.boundingSphere!.center.clone());
    expect(center.distanceTo(controls.target)).toBeLessThan(.0001);
  }
  stage.update({...frame,depth:0,solo:false});
  expect(model.rotation.x).toBe(0);
  expect(model.position).toEqual(new Vector3());
  stage.dispose();
  controls.dispose();
});
