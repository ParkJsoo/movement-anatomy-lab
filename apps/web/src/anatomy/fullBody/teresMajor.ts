import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, MathUtils, Matrix4, Vector3, type Mesh } from 'three';
import { pathGuides, projectStrip, sectionFrame } from './musclePath';
import type { PullArm } from './pullArms';

// Only hanging exercises replace the atlas surface. Preserve the original
// mesh identity for picking and use the same fitted surface for authoring.
const count = 24, rows = 40;
const ring = Array.from({length:count},(_,i)=>[Math.cos(2*Math.PI*i/count),Math.sin(2*Math.PI*i/count)]);
// Separate cap normals from the belly. Both copies follow the same bone.
const cap = (row:number)=>Array.from({length:count},(_,i)=>row*count+i);
export const teresLayout = {
  count:count*(rows+3),
  origin:[...cap(0),...cap(rows+1)],
  insertion:[...cap(rows),...cap(rows+2)],
};

function surface(sign:number) {
  const geometry = new BufferGeometry(), faces:number[] = [];
  geometry.setAttribute('position',new Float32BufferAttribute(new Float32Array(teresLayout.count*3),3));
  for (let j=0;j<rows;j++) for (let i=0;i<count;i++) {
    const a=j*count+i, b=j*count+(i+1)%count;
    faces.push(a,b,b+count,a,b+count,a+count);
  }
  // Short chords across each footprint follow the curvature of the bone.
  for (let i=1;i<count-1;i++) {
    const a = Math.ceil(i/2);
    const tri = i%2 ? [a-1,a,count-a] : [a,count-a-1,count-a];
    faces.push(...tri.map(j=>(rows+2)*count+j),...tri.reverse().map(j=>(rows+1)*count+j));
  }
  geometry.setIndex(sign>0 ? faces : faces.reverse());
  return geometry;
}

// Mirrored atlas millimetres. Cast from outside the inferior scapular border
// and from the medial side of the humerus. Keep a small rendering clearance.
function footprint(bone:Mesh,sign:number,origin:boolean) {
  const strip = ring.map(([u,v])=>origin
    ? new Vector3(250,1199+8*u,11.7+3.3*u+1.35*v)
    : new Vector3(0,1266+11*u,76.5+1.25*v));
  return projectStrip(bone,sign,strip,origin ? -1 : 1,0,.36);
}

function bind(mesh:Mesh,blade:Mesh,arm:Mesh) {
  const sign = mesh.userData.side==='left' ? 1 : -1;
  const start = footprint(blade,sign,true), end = footprint(arm,sign,false);
  const geometry = surface(sign);
  mesh.geometry = geometry;
  const pos = geometry.getAttribute('position'), point = new Vector3();
  const write = (row:number,i:number,p:Vector3)=>pos.setXYZ(row*count+i,sign*p.x*.001,p.y*.001,p.z*.001);
  return (pose:Pick<PullArm,'scapula'|'upper'>)=>{
    const {scapula:from,upper:to} = pathGuides(sign,pose);
    const base = from(108.6,1199,11.7), tip = to(168.5,1266,76.5);
    const lift = MathUtils.smoothstep(tip.y,1280,1400);
    // The guides leave the blade, pass between the long head of the
    // triceps and the latissimus, then approach the shaft in arm space.
    const path = new CatmullRomCurve3([
      base, from(127,1204,23), from(149-6*lift,1216+4*lift,50+18*lift),
      new Vector3(164-16*lift,1235+61*lift,79+42*lift),
      to(132+9*lift,1266+7*lift,63-5*lift),to(153,1266,66+2*lift),tip,
    ]);
    path.arcLengthDivisions = 120;
    const width = from(108.6,1200,11.7).sub(base).normalize();
    const normal = from(109.6,1199,11.7).sub(base).normalize();
    const axis = to(168.5,1267,76.5).sub(tip).normalize();
    const frame = sectionFrame(width,normal);
    // Transport the section along the path before distributing the twist.
    const frames = Array.from({length:rows+1},(_,j)=>{
      const t = j/rows;
      const tangent = path.getTangentAt(t);
      return {center:path.getPointAt(t),tangent,w:frame.step(tangent)};
    });
    const twist = frame.twist(axis);
    // Fit volume to the original atlas muscle across both movements.
    // These dimensions are illustrative, not measures of activation.
    const scale = (163/path.getLength())**.65;
    const origin = start.map(p=>from(p.x,p.y,p.z).sub(base));
    const insertion = end.map(p=>to(p.x,p.y,p.z).sub(tip));
    for (let j=1;j<rows;j++) {
      const {center,tangent,w} = frames[j], t=j/rows;
      w.applyAxisAngle(tangent,twist*MathUtils.smoothstep(t,.1,.92));
      const depth = tangent.clone().cross(w).normalize();
      const bulge = Math.sin(Math.PI*Math.min(1,t/.93))**1.2;
      const taper = MathUtils.smoothstep(t,.68,.86)*(1-MathUtils.smoothstep(t,.88,1));
      const radius = 8+3*t+(14*scale-9)*bulge-3*lift*taper;
      const r = 1.3+8*scale*bulge;
      ring.forEach(([x,y],i)=>{
        point.copy(w).multiplyScalar(x*radius).addScaledVector(depth,y*r);
        if (j<6) point.lerp(origin[i],1-MathUtils.smoothstep(j,0,6));
        if (j>rows-6) point.lerp(insertion[i],MathUtils.smoothstep(j,rows-6,rows));
        point.add(center);
        write(j,i,point);
      });
    }
    for (let i=0;i<count;i++) {
      point.copy(origin[i]).add(base);
      write(0,i,point);write(rows+1,i,point);
      point.copy(insertion[i]).add(tip);
      write(rows,i,point);write(rows+2,i,point);
    }
    pos.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  };
}

export function bindTeres(meshes:Mesh[]) {
  const updates = meshes.filter(m=>m.userData.label==='큰원근').map(mesh=>{
    const side = mesh.userData.side==='left' ? 'left' : 'right';
    const find = (label:string)=>meshes.find(m=>m.userData.side===side && m.userData.label===label);
    const blade = find('어깨뼈'), arm = find('위팔뼈');
    if (!blade || !arm) throw Error('Missing teres major guides');
    const update = bind(mesh,blade,arm);
    update({scapula:new Matrix4(),upper:new Matrix4()});
    return (pose:{left:PullArm;right:PullArm})=>update(pose[side]);
  });
  return (pose:{left:PullArm;right:PullArm})=>updates.forEach(update=>update(pose));
}
