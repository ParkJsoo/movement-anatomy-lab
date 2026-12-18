import { type TypedArray, BufferGeometry, Color, CubicBezierCurve3, Quaternion, Ray, MathUtils, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { PullArm } from './pullArms';

// Original illustrative sheet fitted around the posterior rib cage (mm).
// Each rib of the surface runs from the medial edge to the lateral fold.
// The last rows converge on the humerus. This muscle is absent from the GLBs.
const rows = [
  [8,902,-4, 87,878,-13, 3],
  [6,952,9, 102,934,27, 5],
  [5,1005,20, 114,996,47, 7],
  [5,1063,6, 132,1060,50, 9],
  [7,1114,-11, 153,1124,41, 10],
  [39,1164,-23, 156,1168,28, 10],
  [83,1194,-24, 166,1194,18, 8],
];
const count = 32, steps = 4, levels = (rows.length-1)*steps+1;
// Interpolate the sections once. A monotone slope keeps the folded edge
// inside its two neighbours even near the narrow insertion.
const sections = Array.from({length:levels},(_,k)=>{
  const j = Math.min(rows.length-2,Math.floor(k/steps)), t = k/steps-j;
  const slope = (a:number,b:number)=>a*b>0 ? 2*a*b/(a+b) : 0;
  return rows[j].map((a,i)=>{
    const b = rows[j+1][i], d = b-a;
    const m = j ? slope(a-rows[j-1][i],d) : d;
    const n = rows[j+2] ? slope(d,rows[j+2][i]-b) : d;
    return a+d*t+t*(1-t)*((1-t)*(m-d)+t*(d-n));
  });
});
const throat = levels-1, fold = throat+12, junction = fold+20, endRow = junction+12;
const ring = Array.from({length:count},(_,i)=>[Math.cos(2*Math.PI*i/count),Math.sin(2*Math.PI*i/count)]);
// Keep the Blender groups, landmark set and preview colours on the same ring boundaries.
export const latLayout = {count,throat,fold,junction,endRow};
const label = '넓은등근';
export function addLats(model:Group) {
  for (const side of ['left','right']) {
    const geometry = new BufferGeometry(), indices:number[] = [];
    const position = new Float32BufferAttribute(new Float32Array(count*(endRow+1)*3),3);
    geometry.setAttribute('position',position);
    const colors = new Float32BufferAttribute(new Float32Array(position.count*3),3);
    const belly = new Color(0xb6665c), tendon = new Color(0xf3dfba), color = new Color();
    for (let i=0;i<position.count;i++) {
      const t = MathUtils.smoothstep(Math.floor(i/count),junction-3,junction+1);
      color.copy(belly).lerp(tendon,t);
      colors.setXYZ(i,color.r,color.g,color.b);
    }
    geometry.setAttribute('color',colors);
    for (let j=0;j<endRow;j++) for (let i=0;i<count;i++) {
      const a=j*count+i,b=j*count+(i+1)%count;
      indices.push(a,b,b+count,a,b+count,a+count);
    }
    for (let i=1;i<count-1;i++) {
      const end = count*endRow;
      indices.push(0,i+1,i);
      // Short chords span the attachment strip across its width, not along the shaft.
      const a = Math.ceil(i/2);
      if (i%2) indices.push(end+a-1,end+a,end+count-a);
      else indices.push(end+a,end+count-a-1,end+count-a);
    }
    if (side==='left') indices.reverse();
    geometry.setIndex(indices);
    const mesh = new Mesh(geometry,new MeshStandardMaterial({vertexColors:true}));
    mesh.name = 'latissimus-'+side;
    mesh.userData = {label,side,area:'upper-back',layer:'muscle',en:side+' latissimus dorsi'};
    shape(mesh);
    model.add(mesh);
  }
}

// Project the footprint onto the anterior triangles of each atlas humerus once.
// Retain a small rendering clearance. This location is an anatomical approximation.
function footprint(bone:Mesh,sign:number) {
  const position = bone.geometry.getAttribute('position'), index = bone.geometry.index!;
  const ray = new Ray(new Vector3(),new Vector3(0,0,-1));
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
  const w = new Vector3(-.3,1,0).normalize();
  const depth = w.clone().cross(new Vector3(10,3,-5.45)).normalize();
  const strip = ring.map(([x,y])=>new Vector3(175.6,1262,86.55).addScaledVector(w,-10*x)
    .addScaledVector(depth,-.9*y));
  const heights = new Float64Array(count);
  for (let j=0;j<index.count;j+=3) {
    a.fromBufferAttribute(position,index.getX(j));
    b.fromBufferAttribute(position,index.getX(j+1));
    c.fromBufferAttribute(position,index.getX(j+2));
    if (Math.min(a.y,b.y,c.y)>1.275 || Math.max(a.y,b.y,c.y)<1.253) continue;
    strip.forEach((point,i)=>{
      ray.origin.set(sign*point.x*.001,point.y*.001,.2);
      if (ray.intersectTriangle(a,b,c,false,hit)) heights[i] = Math.max(heights[i],hit.z);
    });
  }
  if (heights.some(z=>z===0)) throw Error('Missing humeral surface');
  return strip.map((v,i)=>v.set(sign*v.x*.001,v.y*.001,heights[i]+.00024));
}

function roundedPath(paths:CubicBezierCurve3[],mid:Vector3,tip:Vector3,lift:number) {
  // Round the tight return around the upper arm in model space. Sample both
  // guides by distance so we can cross their join without resetting the frame.
  const n = 96;
  paths.forEach(path=>{path.arcLengthDivisions = n;});
  const split = paths[0].getLength(), total = split+paths[1].getLength();
  const guide = (distance:number,target:Vector3)=>{
    const j = distance<=split?0:1;
    return paths[j].getPointAt(MathUtils.clamp((distance-(j?split:0))/paths[j].getLength(),0,1),target);
  };
  const q = new Vector3();
  const smooth = (s:number)=>{
    const h = (6+5*lift)*MathUtils.smoothstep(total-s,0,40);
    const result = guide(s,new Vector3()).multiplyScalar(4);
    for (const direction of [-1,1]) for (let j=1;j<=3;j++) {
      const offset = s+direction*j*h;
      // Reflect end samples to preserve the guide endpoints.
      if (offset<0) guide(-offset,q).negate().addScaledVector(mid,2);
      else if (offset>total) guide(2*total-offset,q).negate().addScaledVector(tip,2);
      else guide(offset,q);
      result.addScaledVector(q,4-j);
    }
    return result.multiplyScalar(1/16);
  };
  const centers = Array.from({length:n+1},(_,i)=>smooth(total*i/n));
  const distances = [0];
  for (let i=1;i<=n;i++) distances.push(distances[i-1]+centers[i].distanceTo(centers[i-1]));
  // Extend the last chord for the tangent sample beyond the insertion.
  const atDistance = (s:number)=>{
    let i=1;
    while (i<n && distances[i]<s) i++;
    const t = (s-distances[i-1])/(distances[i]-distances[i-1]);
    return centers[i-1].clone().lerp(centers[i],t);
  };
  return {length:distances[n],atDistance};
}

// Slide sections along the surface with a cubic B-spline. Taper the shift
// into the trunk and stop before the tendon so the insertion stays pinned.
function redistributeFold(positions:TypedArray,lift:number) {
  const base = positions.slice();
  const stride = count*3;
  for (let k=12;k<junction-4;k++) {
    const shift = (-4.15+6.95*lift)*MathUtils.smoothstep(k,12,fold)*(1-MathUtils.smoothstep(k,fold,junction-6));
    const amount = MathUtils.smoothstep(k,12,20)*(1-MathUtils.smoothstep(k,junction-9,junction-4));
    // The narrow lateral edge has less room to slide.
    for (let j=0;j<count;j++) {
      const sample = k+shift*(.78+.22*ring[j][0]);
      const start = Math.floor(sample), t = sample-start, u=1-t;
      const a = u**3/6, b = (4-6*t*t+3*t**3)/6, c = (4-6*u*u+3*u**3)/6, d = t**3/6;
      for (let i=j*3;i<j*3+3;i++) {
        const id = start*stride+i;
        const blend = a*base[id-stride]+b*base[id]+c*base[id+stride]+d*base[id+2*stride];
        positions[k*stride+i] += amount*(blend-base[k*stride+i]);
      }
    }
  }
}

function shape(mesh:Mesh,arm?:PullArm,strip?:Vector3[]) {
  const sign = mesh.userData.side==='left' ? 1 : -1;

  const p = mesh.geometry.getAttribute('position');
  const point = new Vector3();
  const at = (x:number,y:number,z:number) => {
    const q = new Vector3(sign*x,y,z);
    if (arm) q.multiplyScalar(.001).applyMatrix4(arm.upper).multiplyScalar(1000);
    return q.setX(q.x*sign);
  };
  // Control points are in mm in the mirrored atlas frame. at() follows the upper arm.
  // The height-dependent radii and guides are illustrative fits, not force or strain.
  const tip = at(175.6,1262,85.5);
  const lift = MathUtils.smoothstep(tip.y,1284,1406);
  const thickness = 1-.104*lift;
  const write = (row:number,i:number,q:Vector3) => p.setXYZ(row*count+i,q.x*sign*.001,q.y*.001,q.z*.001);
  sections.forEach(([x,y,z,u,v,w,r],k)=>{
    const j = k/steps;
    for (let i=0;i<count;i++) {
      const [cos,sin] = ring[i];
      const t = .5-.5*cos;
      const bow = 4*t*(1-t)*Math.min(j,1)*(10+12*MathUtils.smoothstep(j,3,5));
      point.set(x+(u-x)*t,y+(v-y)*t,z+(w-z)*t*(1+(t-1)*Math.min(j,1))-bow-r*thickness*sin);
      write(k,i,point);
    }
  });
  // Sweep the posterior axillary fold around the lower edge of teres major.
  const mid = new Vector3(178+6*lift,1206+14*lift,58);
  const span = 14+4*lift;
  const near = at(144,1253-32*lift,99);
  const approach = at(166.6,1259,93);
  const paths = [
    new CubicBezierCurve3(mid,new Vector3(mid.x,mid.y,122+101*lift),at(106+13*lift,1239-44*lift,112-14*lift),near),
    new CubicBezierCurve3(near,at(157,1258-27*lift,95+lift),approach,tip),
  ];
  const width = new Vector3(.42,-1,0).normalize();
  const normal = new Vector3(0,0,1);
  const rotation = new Quaternion();
  const widths:Vector3[] = [], tangents:Vector3[] = [], points:Vector3[] = [];
  const {length:arc,atDistance} = roundedPath(paths,mid,tip,lift);
  // Illustrative length in mm. Ease the final belly spacing toward the tendon.
  const tendon = 51;
  const belly = arc-tendon;
  for (let k=fold+1;k<=endRow;k++) {
    const t = (k-fold)/(junction-fold);
    const s = k<=junction ? belly*t+(.82*belly-60)*t**2*(1-t) : belly+tendon*(k-junction)/(endRow-junction);
    const tangent = atDistance(s+4).sub(atDistance(s-4)).normalize();
    width.applyQuaternion(rotation.setFromUnitVectors(normal,tangent));
    normal.copy(tangent);
    points.push(atDistance(s)); tangents.push(tangent); widths.push(width.clone());
  }
  const axis = at(172.6,1272,85.5).sub(tip).normalize();
  let twist = Math.atan2(normal.dot(width.clone().cross(axis)),width.dot(axis));
  // Stay on the same branch when the insertion crosses the half-turn at hang.
  if (twist>1.8) twist-=2*Math.PI;
  const src = new Vector3(), a = new Vector3(), b = new Vector3(), dest = new Vector3();
  for (let k=1;k<=fold-throat;k++) {
    const t=k/(fold-throat), u=1-t;
    for (let i=0;i<count;i++) {
      const [x,y] = ring[i], q=.5-.5*x;
      src.fromBufferAttribute(p,throat*count+i).multiplyScalar(1000);
      src.x *= sign;
      a.set(138+35*q+lift*(-22+37*q),1242-42*q+lift*(36-30*q),-27+55*q*q-7*y-2*lift);
      b.set(mid.x-5*x+5*y+lift*(2-6*x),mid.y+(14+15*lift)*x+2*y,20-22*x-5*lift);
      dest.set(mid.x-.387*span*x+3.68*y,mid.y+.922*span*x+1.55*y,58);
      point.copy(src).multiplyScalar(u**3).addScaledVector(a,3*u*u*t)
        .addScaledVector(b,3*u*t*t).addScaledVector(dest,t**3);
      write(throat+k,i,point);
    }
  }
  for (let k=1;k<=points.length;k++) {
    const t = k/points.length;
    const dir = tangents[k-1];
    const w = widths[k-1].applyAxisAngle(dir,twist*MathUtils.smoothstep(t,0,.85));
    const depth = w.clone().cross(dir).normalize();
    w.lerp(axis,MathUtils.smoothstep(k,points.length-8,points.length)).normalize();
    const length = 10+(span-10)*(1-MathUtils.smoothstep(t,0,.40));
    const r = .9+(3.1+1.2*(1-lift))*(1-MathUtils.smoothstep(t,0,.56));
    for (let i=0;i<count;i++) {
      if (arm && strip && k===points.length) {
        point.copy(strip[i]).applyMatrix4(arm.upper);
        p.setXYZ(endRow*count+i,point.x,point.y,point.z);
      } else {
        const [x,y] = ring[i];
        point.copy(points[k-1]).addScaledVector(w,-length*x).addScaledVector(depth,-r*y);
        write(fold+k,i,point);
      }
    }
  }
  redistributeFold(p.array,lift);
  p.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
}

export function bindLats(meshes:Mesh[]) {
  const lats = meshes.filter(m=>m.userData.label===label).map(mesh=>{
    const left = mesh.userData.side==='left';
    const bone = meshes.find(b=>b.userData.label==='위팔뼈' && b.userData.side===mesh.userData.side);
    return {mesh,left,strip:bone && footprint(bone,left?1:-1)};
  });
  return (pose:{left:PullArm;right:PullArm})=>{
    for (const {mesh,left,strip} of lats) shape(mesh,left?pose.left:pose.right,strip);
  };
}
