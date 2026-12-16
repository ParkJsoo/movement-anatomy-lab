import { readFileSync } from 'node:fs';
import { Box3, Mesh, Ray, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect } from 'vitest';
import type { ArmPose } from './armChain';

export async function atlasMeshes() {
  const meshes:Mesh[] = [];
  for (const name of ['body','body-extra']) {
    const data = new Uint8Array(readFileSync('public/anatomy/'+name+'.glb'));
    const {scene} = await new GLTFLoader().parseAsync(data.buffer,'');
    scene.traverse(item=>{ if (item instanceof Mesh) meshes.push(item); });
  }
  expect(meshes).toHaveLength(376);
  return meshes;
}

// A closed mesh's signed volume and distances across its belly do not change
// under rigid motion. Use them together so translation alone cannot pass.
export function measureShape(mesh:Mesh) {
  const positions = mesh.geometry.getAttribute('position');
  const faces = mesh.geometry.index!;
  const a=new Vector3(), b=new Vector3(), c=new Vector3();
  const bounds = mesh.geometry.boundingBox!;
  const mid = (bounds.min.y+bounds.max.y)/2;
  const belt = (bounds.max.y-bounds.min.y)*.1;
  const ids = Array.from({length:positions.count},(_,i)=>i).filter(i=>Math.abs(positions.getY(i)-mid)<belt);
  const pick = (n:number) => ids[Math.floor(n*ids.length/32)];
  return () => {
    let volume = 0;
    for (let i=0;i<faces.count;i+=3) {
      a.fromBufferAttribute(positions,faces.getX(i));
      b.fromBufferAttribute(positions,faces.getX(i+1));
      c.fromBufferAttribute(positions,faces.getX(i+2));
      volume += a.dot(b.cross(c));
    }
    const widths:number[]=[];
    for (let i=0;i<32;i++) for (let j=0;j<i;j++) {
      widths.push(a.fromBufferAttribute(positions,pick(i)).distanceTo(b.fromBufferAttribute(positions,pick(j))));
    }
    return {volume:Math.abs(volume)/6,widths};
  };
}

export function monitorLegs(meshes:Mesh[]) {
  const labels = ['넙다리곧은근','가쪽넓은근','중간넓은근','안쪽넓은근','큰볼기근','반막근','반힘줄근','넙다리두갈래근 긴갈래'];
  const shapes = meshes.filter(m=>labels.includes(m.userData.label)).map(mesh=>{
    const measure = measureShape(mesh);
    return {measure,base:measure(),label:mesh.userData.label};
  });
  expect(shapes).toHaveLength(16);
  return (t:number)=>{
    for (const {measure,base,label} of shapes) {
      const {volume,widths} = measure();
      expect(Math.abs(volume/base.volume-1),label).toBeLessThan(.05);
      const change = Math.sqrt(widths.reduce((sum,v,i)=>sum+(v-base.widths[i])**2,0)/widths.length);
      if (t===1) expect(change,label).toBeGreaterThan(.00065);
      if (t===0) expect(change,label).toBe(0);
    }
  };
}

export function checkAttachments(meshes:Mesh[],side:number,t:number) {
  // Pairs of nearby vertices in the pinned GLBs, not measured attachment sites.
  const links = [
    ['큰볼기근','넙다리뼈',403,520,477,1061],
    ['큰볼기근','볼기뼈',783,1020,707,1021],
    ['넙다리두갈래근 긴갈래','볼기뼈',2225,17,2235,51],
    ['반막근','볼기뼈',1400,12,1046,4],
    ['반힘줄근','볼기뼈',810,27,528,19],
    ['어깨올림근','고리뼈',1602,11,1602,1022],
    ['위팔세갈래근 긴갈래','어깨뼈',797,10635,642,2687],
    ['어깨세모근 가시부분','어깨뼈',927,1761,608,760],
    ['작은원근','어깨뼈',99,12498,100,2793],
    ['위팔세갈래근 긴갈래','자뼈',145,4,22,215],
    ['위팔세갈래근 가쪽갈래','자뼈',99,140,15,199],
    ['위팔세갈래근 안쪽갈래','자뼈',136,10,136,347],
    ['위팔근','자뼈',277,100,277,253],
    ['위팔두갈래근 긴갈래','노뼈',15,303,26,201],
  ] as const;
  const vertex = (label:string,i:number) => {
    const m = meshes.find(m=>m.userData.label===label && (!m.userData.side || m.userData.side===(side<0?'right':'left')))!;
    return new Vector3().fromBufferAttribute(m.geometry.getAttribute('position'),i).applyMatrix4(m.matrix);
  };
  for (const [a,b,r1,r2,l1,l2] of links) {
    const gap = vertex(a,side<0?r1:l1).distanceTo(vertex(b,side<0?r2:l2));
    expect(gap,a+'–'+b+' at '+t).toBeLessThan(.003);
  }
}

// A shared anatomical pivot alone cannot rule out a bone cutting through
// its neighbour. Cast each edge in the other mesh's local coordinates.
function crosses(source:Mesh,target:Mesh) {
  const relative = target.matrix.clone().invert().multiply(source.matrix);
  const vertices = source.geometry.getAttribute('position');
  const points = Array.from({length:vertices.count},(_,i)=>new Vector3().fromBufferAttribute(vertices,i).applyMatrix4(relative));
  const indices = source.geometry.index!.array;
  const positions = target.geometry.getAttribute('position'), faces = target.geometry.index!.array;
  const other = Array.from({length:positions.count},(_,i)=>new Vector3().fromBufferAttribute(positions,i));
  const box = new Box3(), ray = new Ray(), hit = new Vector3();
  for (let i=0;i<indices.length;i+=3) for (let j=0;j<3;j++) {
    const from = indices[i+j], to = indices[i+(j+1)%3];
    if (from>=to) continue;
    const a = points[from], b = points[to];
    if (!box.set(a,a).expandByPoint(b).intersectsBox(target.geometry.boundingBox!)) continue;
    ray.origin.copy(a);
    ray.direction.subVectors(b,a).normalize();
    for (let k=0;k<faces.length;k+=3) {
      if (ray.intersectTriangle(other[faces[k]],other[faces[k+1]],other[faces[k+2]],false,hit) &&
        hit.distanceToSquared(a)<=b.distanceToSquared(a)) return true;
    }
  }
  return false;
}

export function checkArmClearance(meshes:Mesh[],solve:(depth:number)=>{left:ArmPose;right:ArmPose}) {
  for (const side of ['left','right'] as const) {
    const bone = (label:string)=>meshes.find(m=>m.userData.side===side && m.userData.label===label)!;
    const arm = bone('위팔뼈'), ulna = bone('자뼈'), radius = bone('노뼈');
    const lunate = bone('반달뼈'), scaphoid = bone('손배뼈');
    for (const depth of [0,.25,.5,.75,1]) {
      const pose = solve(depth)[side];
      arm.matrix.copy(pose.upper);
      ulna.matrix.copy(pose.ulna);
      radius.matrix.copy(pose.radius);
      lunate.matrix.copy(pose.hand);
      scaphoid.matrix.copy(pose.hand);
      for (const [a,b] of [[arm,ulna],[arm,radius],[ulna,radius],[ulna,lunate],[radius,scaphoid]]) {
        expect(crosses(a,b)||crosses(b,a),side+' '+a.userData.label+'–'+b.userData.label+' '+depth).toBe(false);
      }
    }
  }
}
