import { Quaternion, Ray, Vector3, type Mesh } from 'three';
import type { PullArm } from './pullArms';

// Path guides use a single mirrored atlas in mm. Only the transforms and
// the rendered mesh use signed model coordinates in metres.
export function pathGuides(sign:number, pose?:Pick<PullArm,'upper'|'scapula'>) {
  const on = (frame:'upper'|'scapula')=>(x:number,y:number,z:number)=>{
    const p = new Vector3(x,y,z);
    if (pose) {
      p.x*=sign;
      p.multiplyScalar(.001).applyMatrix4(pose[frame]).multiplyScalar(1000);
      p.x*=sign;
    }
    return p;
  };
  return {upper:on('upper'),scapula:on('scapula')};
}

// Project a strip once in the bone's rest frame. Each ray starts outside
// the bone and travels horizontally to the nearest face.
export function projectStrip(bone:Mesh, sign:number, starts:Vector3[], dx:number, dz:number, gap:number) {
  const position = bone.geometry.getAttribute('position'), faces = bone.geometry.index!;
  const direction = new Vector3(dx,0,dz).normalize();
  const rays = starts.map(p=>new Ray(p,direction));
  const low = Math.min(...starts.map(p=>p.y)), high = Math.max(...starts.map(p=>p.y));
  const distances = starts.map(()=>Infinity);
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
  const read = (v:Vector3,i:number)=>{
    v.fromBufferAttribute(position,faces.getX(i)).multiplyScalar(1000);
    v.x*=sign;
  };
  for (let j=0;j<faces.count;j+=3) {
    read(a,j);read(b,j+1);read(c,j+2);
    if (Math.min(a.y,b.y,c.y)>high || Math.max(a.y,b.y,c.y)<low) continue;
    rays.forEach((ray,i)=>{
      if (ray.intersectTriangle(a,b,c,false,hit))
        distances[i] = Math.min(distances[i],hit.distanceTo(ray.origin));
    });
  }
  if (distances.some(d=>!Number.isFinite(d))) throw Error('Missing attachment surface on '+bone.name);
  return rays.map((ray,i)=>ray.at(distances[i]-gap,new Vector3()));
}

// Transport each cross section along the centreline before applying twist.
// The two muscles keep their own guide curves, spacing and twist profiles.
export function sectionFrame(width:Vector3,normal:Vector3) {
  const rotation = new Quaternion();
  return {
    step(tangent:Vector3) {
      width.applyQuaternion(rotation.setFromUnitVectors(normal,tangent));
      normal.copy(tangent);
      return width.clone();
    },
    twist(axis:Vector3) {
      return Math.atan2(normal.dot(width.clone().cross(axis)),width.dot(axis));
    },
  };
}
