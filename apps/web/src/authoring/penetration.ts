import { Triangle, Vector3 } from 'three';
import type { Surface } from './surface';

type Node = Surface['root'];
type Face = Surface['faces'][number];
export type Penetration = {
  mm:number; reverse:boolean; vertex:number; face:number;
  insideMm:number[]; nearestMm:number[];
};

// +X parity on closed meshes. Each scanline includes its low endpoint
// and excludes its high endpoint. Always interpolate shared edges in the
// same order, even when a ray hits the diagonal of a triangulated quad.
function scan(a:Vector3,b:Vector3,p:Vector3):false|{x:number;z:number} {
  if (a.y>b.y) return scan(b,a,p);
  if (p.y<a.y || p.y>=b.y) return false;
  const t=(p.y-a.y)/(b.y-a.y);
  return {z:a.z+t*(b.z-a.z),x:a.x+t*(b.x-a.x)};
}
function passes({a,b,c}:Face,p:Vector3) {
  const ab=scan(a,b,p),bc=scan(b,c,p),ca=scan(c,a,p);
  let low=ab||bc,high=ca||bc;
  if (!low || !high) return false;
  if (low.z>high.z) [low,high]=[high,low];
  return p.z>=low.z && p.z<high.z && p.x<low.x+(high.x-low.x)*((p.z-low.z)/(high.z-low.z));
}
function odd(node:Node,p:Vector3):boolean {
  const {min,max}=node.box;
  if (p.x>=max.x || p.y<min.y || p.y>=max.y || p.z<min.z || p.z>=max.z) return false;
  return 'face' in node ? passes(node.face,p) : odd(node.left,p)!==odd(node.right,p);
}
function distanceSq({box:{min,max}}:Node,p:Vector3) {
  const x=Math.max(min.x-p.x,0,p.x-max.x),y=Math.max(min.y-p.y,0,p.y-max.y),z=Math.max(min.z-p.z,0,p.z-max.z);
  return x*x+y*y+z*z;
}

// Symmetric vertex sample, only for pairs with transverse cuts. Keep
// the witness in atlas mm, including which mesh owns the inside point.
export function penetration(a:Surface,b:Surface) {
  const triangle=new Triangle(), near=new Vector3(), tmp=new Vector3();
  let best:Penetration|undefined;
  let minSq=Infinity, face=-1, peakSq=1e-16;
  function closest(node:Node,p:Vector3) {
    if ('face' in node) {
      const f=node.face;
      triangle.set(f.a,f.b,f.c).closestPointToPoint(p,tmp);
      const d=tmp.distanceToSquared(p);
      if (d<minSq) { minSq=d; face=f.index; near.copy(tmp); }
      return;
    }
    const l=distanceSq(node.left,p),r=distanceSq(node.right,p);
    if (l<=r) {
      if (l<minSq) closest(node.left,p);
      if (r<minSq) closest(node.right,p);
    } else {
      if (r<minSq) closest(node.right,p);
      if (l<minSq) closest(node.left,p);
    }
  }
  function sample(source:Surface,target:Surface,reverse:boolean) {
    for (let vertex=0;vertex<source.vertices.length;vertex++) {
      const p=source.vertices[vertex];
      if (!target.root.box.containsPoint(p) || !odd(target.root,p)) continue;
      minSq=Infinity;
      closest(target.root,p);
      if (!Number.isFinite(minSq)) throw Error('Invalid distance '+source.mesh.name);
      if (minSq>peakSq) {
        peakSq=minSq;
        best={mm:Math.sqrt(minSq)*1000,reverse,vertex,face,
          insideMm:p.toArray().map(x=>x*1000),nearestMm:near.toArray().map(x=>x*1000)};
      }
    }
  }
  sample(a,b,false);
  sample(b,a,true);
  return best;
}
