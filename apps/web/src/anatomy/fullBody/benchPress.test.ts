import { Group, Matrix4, OrthographicCamera, Quaternion, Scene, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { expect, it } from 'vitest';
import { crossings, strain, surface } from '../../authoring/surface';
import { benchArms } from './benchArms';
import bench from './benchPress';
import { cycle, phaseAt } from './cycle';
import { padHeight } from './flatBench';
import { atlasMeshes } from './rigChecks';
import { motionStage } from './stage';

it('내리고 올리는 양쪽 구간에서 같은 거리만큼 바벨을 끌 수 있다',()=>{
  const {drag,travel} = bench.control;
  for (const start of [0,1]) {
    const phase = drag(start,.4);
    expect(phase>.5).toBe(start===1);
    const drop = benchArms(0).bar.z-benchArms(cycle(phase)).bar.z;
    expect(drop).toBeCloseTo(.4*travel,4);
    expect(drag(phase,1)).toBe(.5);
    expect(drag(phase,-1)).toBe(start);
  }
});

it('누운 전신의 지지점과 가슴 앞 간격을 유지하고 삼두근 단독 보기에서 원래 배치로 돌아온다',async()=>{
  const meshes = await atlasMeshes();
  const model = new Group(), scene = new Scene();
  model.scale.setScalar(1000);
  model.add(...meshes);
  scene.add(model);
  const camera = new OrthographicCamera(-1000,1000,1000,-1000,1,9000);
  const controls = new OrbitControls(camera,document.createElement('canvas'));
  camera.position.fromArray(bench.initialFocus().camera.position);
  controls.target.set(0,600,0);
  controls.update();
  const stage = motionStage(bench,scene,model,meshes,camera,controls);
  const equipment = scene.children.find(m=>m!==model)!;
  const button = document.createElement('button');
  document.createElement('div').append(button);
  const update = (phase:number,follow:string|null=null,solo=false)=>{
    const frame = {definition:bench,label:'벤치프레스',phase,follow,handle:{current:button},overlays:[],solo,opacity:1,reveal:false};
    stage.update(frame);
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    stage.place(frame,1000,1000);
  };
  const point = new Vector3();
  function contacts() {
    const gaps = new Map<string,number>();
    for (const m of meshes) {
      const {area,side} = m.userData;
      const foot = area==='ankle-foot';
      if (!foot && !['head','upper-back','hip'].includes(area)) continue;
      const p = m.geometry.getAttribute('position');
      let gap = Infinity;
      for (let i=0;i<p.count;i++) {
        point.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
        if (foot) gap = Math.min(gap,point.y);
        else if (Math.abs(point.x)<130) gap = Math.min(gap,point.y-padHeight(point.z));
      }
      const key = foot ? side : area;
      gaps.set(key,Math.min(gaps.get(key)??Infinity,gap));
    }
    return gaps;
  }
  update(0);
  const base = contacts(), placement = model.matrixWorld.clone();
  expect(base.size).toBe(5);
  for (const [key,gap] of base) expect(Math.abs(gap),key).toBeLessThan(2);
  const start = parseFloat(button.style.top);
  for (const phase of [.125,.25,.375,.5]) {
    update(phase);
    expect(contacts()).toEqual(base);
  }
  expect(parseFloat(button.style.top)).toBeGreaterThan(start+150);
  const bar = equipment.children[1].position;
  expect(bar.distanceTo(model.localToWorld(benchArms(1).bar))).toBeLessThan(.001);
  let clearance = Infinity;
  for (const m of meshes.filter(m=>m.userData.area==='chest')) {
    const p = m.geometry.getAttribute('position');
    for (let i=0;i<p.count;i++) {
      point.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
      clearance = Math.min(clearance,Math.hypot(point.y-bar.y,point.z-bar.z)-14);
    }
  }
  expect(clearance).toBeGreaterThan(0);
  expect(clearance).toBeLessThan(6);
  for (const label of ['어깨뼈','빗장뼈']) {
    const id = meshes.find(m=>m.userData.label===label && m.userData.side==='left')!.name;
    update(0,id);
    const eye = camera.position.clone(), zoom = camera.zoom;
    update(.5,id);
    expect(camera.position.distanceTo(eye)).toBeLessThan(1e-6);
    expect(equipment.visible).toBe(true);
    update(.5,id,true);
    expect(camera.zoom).toBeGreaterThan(zoom);
    expect(equipment.visible).toBe(false);
    update(.5,id);
    expect(camera.zoom).toBe(zoom);
    expect(equipment.visible).toBe(true);
  }
  const triceps = meshes.find(m=>m.userData.label==='위팔세갈래근 가쪽갈래' && m.userData.side==='right')!;
  const direction = (depth:number)=>model.quaternion.clone().multiply(new Quaternion().setFromRotationMatrix(benchArms(depth).right.upper));
  update(0,triceps.name);
  const view = camera.position.clone().sub(controls.target).normalize();
  for (const depth of [0,.25,.5,.75,1]) {
    const axis = new Vector3(-.048,-.276,0).transformDirection(benchArms(depth).right.upper).applyQuaternion(model.quaternion);
    expect(Math.abs(view.dot(axis))).toBeLessThan(.35);
  }
  update(.5,triceps.name);
  expect(equipment.visible).toBe(false);
  expect(button.style.visibility).toBe('hidden');
  update(.5,triceps.name,true);
  const reference = direction(1);
  update(0,triceps.name,true);
  expect(direction(0).angleTo(reference)).toBeLessThan(1e-6);
  update(0);
  expect(model.matrixWorld.equals(placement)).toBe(true);
  expect(equipment.visible).toBe(true);
  stage.dispose();
  expect(scene.children).toEqual([model]);
  controls.dispose();
});

it('흉곽을 기준으로 양쪽 견갑대가 움직이며 뼈 표면이 교차하지 않는다',async()=>{
  const meshes = await atlasMeshes();
  const rig = bench.bind(meshes);
  const bones = meshes.filter(m=>m.userData.layer==='bone');
  const thorax = bones.filter(m=>/^(갈비뼈|복장뼈|등뼈)/.test(m.userData.label)).map(surface);
  const arms = bones.filter(m=>['어깨뼈','위팔뼈','빗장뼈'].includes(m.userData.label)).map(surface);
  expect(arms).toHaveLength(6);
  expect(thorax.some(s=>s.mesh.userData.label==='등뼈6')).toBe(true);
  rig.apply(0);
  const start = arms.map(a=>a.mesh.matrix.clone());
  for (const phase of [0,.0625,.125,.1875,.25,.3125,.375,.4375,.5,.75,1]) {
    rig.apply(phase);
    for (const part of thorax) expect(part.mesh.matrix.equals(new Matrix4())).toBe(true);
    for (const a of arms) a.update();
    for (const [i,a] of arms.entries()) {
      const {label} = a.mesh.userData;
      if (phase===.5 && label!=='위팔뼈') {
        const angle = new Quaternion().setFromRotationMatrix(start[i])
          .angleTo(new Quaternion().setFromRotationMatrix(a.mesh.matrix));
        expect(angle,label).toBeGreaterThan(.09);
        expect(angle,label).toBeLessThan(.18);
      }
      if (phase===1) expect(a.mesh.matrix.equals(start[i])).toBe(true);
      for (const b of [...arms.slice(i+1),...thorax]) {
        expect(crossings(a,b).value,label+'–'+b.mesh.userData.label).toBe(0);
      }
    }
  }
  rig.dispose();
},15000);

it('근육 보정이 예시 자세에서 원엎침근과 위팔두갈래근의 교차를 앞당기지 않는다',async()=>{
  const meshes = await atlasMeshes();
  const rig = bench.bind(meshes);
  const pairs = ['', 'M'].map(side=>['FJ1474','FJ1478'].map(id=>surface(meshes.find(m=>m.name===id+side)!)));
  for (const index of [416,420,422]) {
    for (const original of [true,false]) {
      rig.apply(phaseAt(index/512,0),false,original);
      for (const [a,b] of pairs) {
        a.update();
        b.update();
        expect(crossings(a,b).value,a.mesh.name).toBe(0);
      }
    }
  }
  rig.dispose();
});

it('가슴과 어깨의 두께 보정이 하강 초기에 새 면적 감소나 자기 교차를 만들지 않는다',async()=>{
  const meshes = await atlasMeshes();
  const rig = bench.bind(meshes);
  const chest = meshes.filter(m=>/^FJ1464M?$/.test(m.name)).map(surface);
  expect(chest).toHaveLength(2);
  const shapes = chest.map(strain);
  const deltoid = surface(meshes.find(m=>m.name==='FJ1467')!);
  for (const original of [true,false]) {
    rig.apply(phaseAt(.21875,0),false,original);
    chest.forEach((s,i)=>{
      s.update();
      expect(shapes[i]().collapse.value).toBeLessThan(.8);
    });
    rig.apply(phaseAt(.2421875,0),false,original);
    deltoid.update();
    expect(crossings(deltoid,deltoid).value).toBe(0);
  }
  rig.dispose();
});
