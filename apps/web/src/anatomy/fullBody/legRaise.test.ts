import { Group, Mesh, Ray, Quaternion, OrthographicCamera, Scene, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { expect, it } from 'vitest';
import { center } from './barGrip';
import { atlasMeshes, measureShape } from './rigChecks';
import { atSide } from './standingRig';
import { motionStage } from './stage';
import { hangingRaise } from './hangingRaise';
import { raisedLegs } from './legRaise';

// Previously these two iliacus vertices moved 12–13 mm into the pelvis.
// Count intersections in bone space so the test is independent of body tilt.
function insidePelvis(pelvis:Mesh, point:Vector3) {
  const ray = new Ray(pelvis.worldToLocal(point),new Vector3(.02,.01,1).normalize());
  const vertices = pelvis.geometry.getAttribute('position'), faces = pelvis.geometry.index!;
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
  let crossings = 0;
  for (let i=0;i<faces.count;i+=3) {
    a.fromBufferAttribute(vertices,faces.getX(i));
    b.fromBufferAttribute(vertices,faces.getX(i+1));
    c.fromBufferAttribute(vertices,faces.getX(i+2));
    if (ray.intersectTriangle(a,b,c,false,hit)) crossings++;
  }
  return crossings%2===1;
}

it.each([true,false])('손을 고정하고 다리를 올리며 고관절 근육과 단독 보기를 유지한다 (무릎 굽힘 %s)',async bent=>{
  const definition = hangingRaise(bent);
  const meshes = await atlasMeshes();
  const model = new Group(), scene = new Scene();
  model.scale.setScalar(1000);
  model.add(...meshes);
  scene.add(model);
  const camera = new OrthographicCamera(-1300,1300,1300,-1300,1,9000);
  const controls = new OrbitControls(camera,document.createElement('canvas'));
  camera.position.set(1500,1050,-3000);
  const selected = meshes.filter(m=>['큰허리근','엉덩근','넙다리곧은근','반막근','큰볼기근'].includes(m.userData.label));
  const measures = selected.map(measureShape);
  expect(measures).toHaveLength(10);
  const rest = measures.map(measure=>measure());
  const stage = motionStage(definition,scene,model,meshes,camera,controls);
  const bar = scene.children.find(m=>m!==model)!;
  const fixed = bar.position.clone();
  const sample = (phase:number,follow:string|null=null)=>{
    stage.update({definition,phase,label:'레이즈',follow,solo:!!follow,handle:{current:null},overlays:[],opacity:1,reveal:false});
    scene.updateMatrixWorld();
  };
  const point = (mesh:Mesh,id:number)=>mesh.localToWorld(new Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'),id));
  const heights:number[] = [];
  for (const phase of [0,.125,.25,.375,.5,.75,1]) {
    sample(phase);
    expect(bar.position.equals(fixed)).toBe(true);
    for (const sign of [1,-1]) {
      const find = (label:string)=>meshes.find(b=>b.userData.label===label && b.userData.side===(sign===1?'left':'right'))!;
      const grip = find('손배뼈').localToWorld(atSide(center,sign));
      expect(grip.distanceTo(fixed.clone().setX(sign*345))).toBeLessThan(.01);
      for (const [label,left,boneLeft,right,boneRight] of [['큰허리근',195,1015,153,1142],['엉덩근',654,993,568,1126]] as const) {
        const a = point(find(label),sign===1?left:right);
        const b = point(find('넙다리뼈'),sign===1?boneLeft:boneRight);
        expect(a.distanceTo(b)).toBeLessThan(3);
      }
      if (sign===-1) {
        for (const id of [1300,1375]) {
          expect(insidePelvis(find('볼기뼈'),point(find('엉덩근'),id)),phase+' / '+id).toBe(false);
        }
      }
      if (sign===1) {
        const bone = find(bent?'무릎뼈':'정강뼈');
        const vertices = bone.geometry.getAttribute('position');
        let distal = 0;
        for (let i=1;i<vertices.count;i++) if (vertices.getY(i)<vertices.getY(distal)) distal = i;
        heights.push(point(bone,distal).y);
      }
    }
    for (const [i,measure] of measures.entries()) {
      const {volume,widths} = measure();
      expect(Math.abs(volume/rest[i].volume-1)).toBeLessThan(.05);
      if (phase===.5) expect(widths,selected[i].userData.label).not.toEqual(rest[i].widths);
    }
  }
  expect(heights.slice(0,5)).toEqual(heights.slice(0,5).sort((a,b)=>a-b));
  expect(heights[4]-heights[0]).toBeGreaterThan(bent?350:720);
  expect(heights[6]).toBeCloseTo(heights[0]);
  const muscle = meshes.find(m=>m.userData.label==='넙다리곧은근')!;
  const world = (progress:number)=>model.quaternion.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),raisedLegs(progress,bent).thigh));
  sample(0,muscle.name);
  const start = world(0);
  sample(.5,muscle.name);
  expect(world(1).angleTo(start)).toBeLessThan(.00001);
  sample(.5);
  expect(bar.visible).toBe(true);
  expect(world(1).angleTo(start)).toBeGreaterThan(1);
  stage.dispose();
  controls.dispose();
});
