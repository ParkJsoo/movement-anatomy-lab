import { Group, Mesh, Triangle, OrthographicCamera, Scene, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { expect, it } from 'vitest';
import { addLats, bindLats, latLayout } from './latissimus';
import { pullArms } from './pullArms';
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
  const rest = new Map<Mesh,Vector3[]>();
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
      const {count,endRow,junction} = latLayout;
      const bone = find('위팔뼈');
      const inverse = bone.matrix.clone().invert();
      const local = (id:number)=>new Vector3().fromBufferAttribute(pos,id).applyMatrix4(inverse);
      const strip = Array.from({length:count},(_,k)=>local(endRow*count+k));
      const bend = local(junction*count);
      if (!rest.has(m)) {
        expect(pos.count).toBe((endRow+1)*count);
        expect(strip[0].distanceTo(strip[count/2])).toBeGreaterThan(.018);
        const colors = m.geometry.getAttribute('color');
        expect(colors.getZ(endRow*count)).toBeGreaterThan(colors.getZ(0));
        const p = bone.geometry.getAttribute('position'), faces = bone.geometry.index!;
        const triangle = new Triangle(), v = new Vector3();
        for (const tip of strip) {
          let gap = Infinity;
          for (let j=0;j<faces.count;j+=3) {
            triangle.a.fromBufferAttribute(p,faces.getX(j));
            triangle.b.fromBufferAttribute(p,faces.getX(j+1));
            triangle.c.fromBufferAttribute(p,faces.getX(j+2));
            gap = Math.min(gap,triangle.closestPointToPoint(tip,v).distanceTo(tip));
          }
          expect(gap).toBeGreaterThan(.0001);
          expect(gap).toBeLessThan(.0003);
        }
        rest.set(m,[...strip,bend]);
      }
      const initial = rest.get(m)!;
      const drift = Math.max(...strip.map((tip,k)=>tip.distanceTo(initial[k])));
      expect(drift).toBeLessThan(.000001);
      if (phase===.5) expect(bend.distanceTo(initial[count])).toBeGreaterThan(.0001);
      if (phase===1) expect(bend.distanceTo(initial[count])).toBeLessThan(.000001);
    }
  }
  sample(0,lats[0].name,true);
  sample(.5,lats[0].name,true);
  expect(controls.target.distanceTo(lats[0].localToWorld(lats[0].geometry.boundingSphere!.center.clone()))).toBeLessThan(.01);
  expect(bar.visible).toBe(false);
  sample(0);
  expect(bar.visible).toBe(true);
  expect(model.position.length()).toBeLessThan(.01);
  const {id,phase} = definition.muscleFit!;
  const frame = {definition,phase,label:'풀업',follow:id,solo:false,handle:{current:null},
    overlays:[],opacity:1,reveal:false,refocus:1};
  stage.update(frame);
  const zoom = camera.zoom, target = controls.target.clone();
  camera.zoom = .3;
  controls.target.x += 30;
  stage.update({...frame,original:true});
  expect(camera.zoom).toBe(.3);
  stage.update(frame);
  expect(controls.target.x-target.x).toBeCloseTo(30);
  stage.update({...frame,refocus:2});
  expect(camera.zoom).toBe(zoom);
  expect(controls.target.distanceTo(target)).toBeLessThan(.001);
  stage.dispose();
  controls.dispose();
});

// Ring centroids measure the shape of the illustration in mm, not fibre strain.
function latPath(mesh:Mesh) {
  const {count,throat,fold,junction,endRow} = latLayout;
  const position = mesh.geometry.getAttribute('position');
  const point = new Vector3(), previous = new Vector3(), direction = new Vector3();
  let bend = 0, belly = 0, tendon = 0;
  for (let row=throat;row<=endRow;row++) {
    const center = new Vector3();
    for (let i=0;i<count;i++) center.add(point.fromBufferAttribute(position,row*count+i));
    center.multiplyScalar(1000/count);
    const segment = center.clone().sub(previous);
    if (row>throat+1) bend = Math.max(bend,direction.angleTo(segment)*180/Math.PI);
    if (row>junction) tendon += segment.length();
    else if (row>fold) belly += segment.length();
    previous.copy(center);
    direction.copy(segment);
  }
  return {belly,tendon,bend};
}

it.each([['풀업',false,.42],['견갑 풀업',true,.85]] as const)('%s에서 양쪽 광배근의 접힘과 힘줄 길이 변화를 제한한다',async(_,straight,minRatio)=>{
  const model = new Group();
  addLats(model);
  const lats = model.children.filter((m):m is Mesh=>m instanceof Mesh);
  expect(lats).toHaveLength(2);
  const bones = (await atlasMeshes()).filter(m=>m.userData.label==='위팔뼈');
  const update = bindLats([...bones,...lats]);
  update(pullArms(0,straight));
  const start = lats.map(latPath);
  for (let step=0;step<=48;step++) {
    update(pullArms(step/48,straight));
    lats.forEach((mesh,i)=>{
      const {belly,tendon,bend} = latPath(mesh);
      expect(bend).toBeLessThan(35);
      expect(Math.abs(tendon-51)).toBeLessThan(.25);
      expect(belly/start[i].belly).toBeGreaterThan(minRatio);
      if (step===48) expect(belly/start[i].belly).toBeLessThan(straight ? .95 : .55);
    });
  }
});

it('풀업의 등판 양쪽은 몸통 기준으로 짧아지고 복귀하며 기존 형상과 전환해도 힘줄이 유지된다',()=>{
  const model=new Group();
  pullUp.addSurfaces!(model);
  const lats=model.children as Mesh[];
  const rig=pullUp.bind(lats);
  const materials=lats.map(m=>pullUp.muscleMaterial!(m));
  const originalFields=lats.map(m=>m.geometry.getAttribute('fibre'));
  const {count,junction}=latLayout;
  const sample=(phase:number,original=false)=>{
    rig.apply(phase,false,original);
    return lats.map(m=>m.geometry.attributes.position.array.slice());
  };
  const start=sample(0);
  const fan=lats.map(m=>m.geometry.getAttribute('fibre'));
  const mid=sample(.25);
  const top=sample(.5);
  const old=sample(.5,true);
  lats.forEach((m,i)=>expect(m.geometry.getAttribute('fibre')).toBe(originalFields[i]));
  const down=sample(.75);
  const end=sample(1);
  for (let i=0;i<2;i++) {
    const flank=(14*count+count/2)*3;
    const y=flank+1;
    expect(start[i][y]-mid[i][y]).toBeGreaterThan(.005);
    expect(mid[i][y]-top[i][y]).toBeGreaterThan(.005);
    // Check the reference silhouette in metres, not just a nonzero delta.
    expect(Math.abs(start[i][flank])).toBeCloseTo(.14134,3);
    expect(Math.abs(top[i][flank])).toBeCloseTo(.14891,3);
    const rim=Array.from({length:17},(_,r)=>start[i][(20+r)*count*3+1]);
    expect(Math.max(...rim)-rim[16]).toBeLessThan(.006);
    expect(lats[i].geometry.getAttribute('fibre')).toBe(fan[i]);
    expect(fan[i]).not.toBe(originalFields[i]);
    expect(fan[i].getZ(0)).toBeGreaterThan(.9);
    expect(fan[i].getZ(14*count+8)).toBeLessThan(.05);
    expect(top[i].slice(junction*count*3)).toEqual(old[i].slice(junction*count*3));
    expect(top[i].slice(0,count*3)).toEqual(start[i].slice(0,count*3));
    expect(down[i]).toEqual(mid[i]);
    expect(end[i]).toEqual(start[i]);
    materials[i].dispose();
  }
  rig.dispose?.();
});

it('풀업 시점은 광배근의 전체 움직임을 담고 철봉과 양쪽 그립의 화면 위치를 고정한다',()=>{
  const model=new Group(),scene=new Scene();
  scene.add(model);
  model.scale.setScalar(1000);
  pullUp.addSurfaces!(model);
  const camera=new OrthographicCamera(-1,1,1,-1,1,9000);
  const controls=new OrbitControls(camera,document.createElement('canvas'));
  const meshes=model.children as Mesh[];
  const stage=motionStage(pullUp,scene,model,meshes,camera,controls);
  const bar=scene.children.find(m=>m!==model)!;
  const update=(phase:number,original=false)=>{
    stage.update({definition:pullUp,phase,original,label:'풀업',follow:null,solo:false,
      handle:{current:null},overlays:[],opacity:1,reveal:false});
    camera.updateMatrixWorld();
  };
  for (const view of ['bar','back','angle'] as const) {
    const focus=pullUp.backFocus!(view);
    controls.target.fromArray(focus.center);
    camera.position.fromArray(focus.camera!.position);
    controls.update();
    camera.zoom=focus.camera!.zoom;
    camera.top=focus.span/2;
    camera.right=camera.top*focus.widthRatio!;
    camera.left=-camera.right;
    camera.bottom=-camera.top;
    camera.updateProjectionMatrix();
    update(0);
    const projectBar=()=>[-614,-345,345,614].map(x=>bar.localToWorld(new Vector3(x,0,0)).project(camera));
    const fixed=projectBar();
    if (view==='bar') for (const point of fixed) {
      expect(Math.abs(point.x)).toBeLessThan(1);
      expect(point.y).toBeGreaterThan(.4);
      expect(point.y).toBeLessThan(.9);
    }
    const start=model.position.clone().project(camera);
    for (const phase of [.25,.5,.75,1]) {
      update(phase);
      expect(bar.visible).toBe(true);
      projectBar().forEach((p,i)=>expect(p.distanceTo(fixed[i])).toBeLessThan(1e-6));
      const rise=model.position.clone().project(camera).y-start.y;
      if (phase===.5) expect(rise).toBeGreaterThan(.65);
      if (phase===1) expect(rise).toBeCloseTo(0);
      for (const mesh of meshes) {
        const p=mesh.geometry.attributes.position;
        let extent=0;
        for (let i=0;i<latLayout.fold*latLayout.count;i++) {
          const vertex=new Vector3().fromBufferAttribute(p,i);
          const ndc=mesh.localToWorld(vertex).project(camera);
          extent=Math.max(extent,Math.abs(ndc.x),Math.abs(ndc.y));
        }
        expect(extent).toBeLessThan(1);
      }
    }
    camera.zoom=2;
    camera.position.x+=150;
    controls.update();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const moved=projectBar();
    update(.5,true);
    projectBar().forEach((p,i)=>expect(p.distanceTo(moved[i])).toBeLessThan(1e-6));
    expect(camera.zoom).toBe(2);
  }
  stage.dispose();
  controls.dispose();
});
