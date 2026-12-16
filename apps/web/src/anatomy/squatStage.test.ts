import { BoxGeometry, Group, Mesh, OrthographicCamera, Scene, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { expect, it } from 'vitest';
import { motionStage } from './fullBody/stage';
import squat from './fullBody/squat';
import { squatDepth, squatPose } from './squatRig';

it('위에서 확대해도 고리는 골반 투영점에 있고 가려지면 사라진다',()=>{
  const world = new Scene(), model = new Group();
  model.scale.setScalar(1000);
  const camera = new OrthographicCamera(-600,600,800,-800,1,9000);
  const controls = new OrbitControls(camera,document.createElement('canvas'));
  const stage = motionStage(squat,world,model,[],camera,controls);
  const button = document.createElement('button');
  document.createElement('div').append(button);
  const frame = {definition:squat,label:'스쿼트',phase:0,solo:false,follow:null,handle:{current:button},overlays:[],opacity:1,reveal:false};
  controls.target.set(0,750,0);
  camera.position.set(0,3500,900);
  camera.zoom = 2;
  camera.updateProjectionMatrix();
  controls.update();
  camera.updateMatrixWorld();
  for (const phase of [0,.25,.5]) {
    stage.update({...frame,phase});
    stage.place(frame,1200,1600);
    const point = squatPose(squatDepth(phase)).pelvis.multiplyScalar(1000);
    point.x = 0;
    point.project(camera);
    expect(button.style.visibility).toBe('visible');
    expect(parseFloat(button.style.left)).toBeCloseTo(600);
    expect(parseFloat(button.style.top)).toBeCloseTo((1-point.y)*800);
  }
  const panel = document.createElement('div');
  panel.getBoundingClientRect = ()=>new DOMRect(550,0,100,1600);
  stage.place({...frame,overlays:[{current:panel}]},1200,1600);
  expect(button.style.visibility).toBe('hidden');
  stage.place(frame,1200,1600);
  expect(button.style.visibility).toBe('visible');
  stage.place(frame,1200,1600,panel);
  expect(button.style.visibility).toBe('hidden');
  stage.dispose();
  controls.dispose();
});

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
  const stage = motionStage(squat,world, model, [muscle], camera, controls);
  const frame = {definition:squat,label:'스쿼트',phase:.15,solo:true,follow:muscle.name,handle:{current:null},overlays:[],opacity:1,reveal:false};
  stage.update(frame);
  const view = camera.position.clone().sub(controls.target);
  const axis = area==='thigh' ? 'thigh' : 'trunk';
  for (const phase of [.3,.5,.75,1,0]) {
    stage.update({...frame,phase});
    expect(model.rotation.x+squatPose(squatDepth(phase))[axis]).toBeCloseTo(squatPose(squatDepth(.15))[axis],8);
    expect(camera.position.clone().sub(controls.target).distanceTo(view)).toBeLessThan(.0001);
    const center = muscle.localToWorld(muscle.geometry.boundingSphere!.center.clone());
    expect(center.distanceTo(controls.target)).toBeLessThan(.0001);
  }
  stage.update({...frame,phase:0,solo:false});
  expect(model.quaternion.toArray()).toEqual([0,0,0,1]);
  expect(model.position).toEqual(new Vector3());
  stage.dispose();
  controls.dispose();
});

it('스쿼트 직접 조작은 하강과 복귀 구간을 구별하고 깊이 범위를 지킨다',()=>{
  const {step,drag,toggle} = squat.control;
  expect(step(.25,1)).toBeCloseTo(1-step(.75,1));
  expect(drag(.75,.2)).toBeGreaterThan(.5);
  expect(drag(.25,.2)).toBeLessThan(.5);
  expect(drag(.75,-1)).toBe(1);
  expect(toggle(.5)).toBe(0);
  expect(toggle(0)).toBe(.5);
});
