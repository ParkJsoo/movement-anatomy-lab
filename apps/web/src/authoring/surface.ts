import { Box3, Vector3, type Mesh } from 'three';

type Face = {
  a:Vector3; b:Vector3; c:Vector3; index:number;
  box:Box3; normal:Vector3;
};
type Node = {box:Box3; face:Face} | {box:Box3; left:Node; right:Node};

function tree(faces:Face[]):Node {
  if (faces.length===1) return {box:faces[0].box,face:faces[0]};
  const box = new Box3();
  for (const f of faces) box.union(f.box);
  const {x,y,z} = box.getSize(new Vector3());
  const axis = x>=y && x>=z ? 'x' : y>=z ? 'y' : 'z';
  const center = (f:Face)=>f.box.min[axis]+f.box.max[axis];
  faces.sort((a,b)=>center(a)-center(b));
  const half = faces.length>>1;
  return {box,left:tree(faces.slice(0,half)),right:tree(faces.slice(half))};
}

function refit(n:Node):Box3 {
  if ('left' in n) n.box.copy(refit(n.left)).union(refit(n.right));
  return n.box;
}

// All calculations in atlas metres. Refit the same hierarchy after every seek.
export function surface(mesh:Mesh) {
  const p = mesh.geometry.getAttribute('position'), indices = mesh.geometry.index?.array;
  if (!indices?.length || indices.length%3) throw Error('Index required '+mesh.name);
  const vertices = Array.from({length:p.count},()=>new Vector3());
  const faces:Face[] = [];
  for (let i=0;i<indices.length;i+=3) {
    const [a,b,c] = [vertices[indices[i]],vertices[indices[i+1]],vertices[indices[i+2]]];
    if (!a || !b || !c) throw Error('Invalid face '+mesh.name);
    faces.push({a,b,c,index:i/3,normal:new Vector3(),box:new Box3()});
  }
  const u = new Vector3(), v = new Vector3();
  function read() {
    for (let i=0;i<vertices.length;i++) {
      const point = vertices[i].fromBufferAttribute(p,i).applyMatrix4(mesh.matrix);
      if (!Number.isFinite(point.x+point.y+point.z)) throw Error('Invalid vertex '+mesh.name);
    }
    for (const {a,b,c,box,normal} of faces) {
      box.set(a,a).expandByPoint(b).expandByPoint(c);
      normal.crossVectors(u.subVectors(b,a),v.subVectors(c,a)).normalize();
    }
  }
  read();
  const root = tree(faces.slice());
  return {root,mesh,faces,vertices,update() { read(); refit(root); }};
}

export type Surface = ReturnType<typeof surface>;

// A transverse edge must pass through the open interior of the opposite
// triangle. Exclude tangency, shared boundaries and coplanar contact.
const eps = 1e-8;
const edge = new Vector3(), delta = new Vector3(), point = new Vector3();
function inside(a:Vector3,b:Vector3,n:Vector3) {
  edge.subVectors(b,a);
  const tolerance = eps*edge.length();
  return edge.cross(delta.subVectors(point,a)).dot(n)>tolerance;
}
function cut(u:Vector3,v:Vector3,{a,b,c,normal}:Face) {
  const s = delta.subVectors(u,a).dot(normal), t = delta.subVectors(v,a).dot(normal);
  if (!(s>eps && t < -eps || s < -eps && t>eps)) return false;
  point.lerpVectors(u,v,s/(s-t));
  return inside(a,b,normal) && inside(b,c,normal) && inside(c,a,normal);
}
function hits({a,b,c}:Face,f:Face) {
  return cut(a,b,f) || cut(b,c,f) || cut(c,a,f);
}

export function crossings(first:Surface,second:Surface,visitHit?:(first:number,second:number)=>void) {
  let count = 0;
  let sample:{faces:number[];pointMm:number[]}|undefined;
  function visit(a:Node,b:Node) {
    if (!a.box.intersectsBox(b.box)) return;
    if (a===b) {
      if ('left' in a) {
        visit(a.left,a.left);
        visit(a.right,a.right);
        visit(a.left,a.right);
      }
    } else if ('left' in a) {
      visit(b,a.left);
      visit(b,a.right);
    } else if ('left' in b) {
      visit(a,b.left);
      visit(a,b.right);
    } else {
      const f=a.face, g=b.face;
      if (first===second && (f.a===g.a || f.a===g.b || f.a===g.c ||
          f.b===g.a || f.b===g.b || f.b===g.c || f.c===g.a || f.c===g.b || f.c===g.c)) return;
      if (hits(f,g) || hits(g,f)) {
        count++;
        if (visitHit) {
          if (first.faces[f.index]===f) visitHit(f.index,g.index);
          else visitHit(g.index,f.index);
        }
        if (!sample) {
          const faces = first.faces[f.index]===f ? [f.index,g.index] : [g.index,f.index];
          sample = {faces,pointMm:point.toArray().map(x=>x*1000)};
        }
      }
    }
  }
  visit(first.root,second.root);
  return {value:count,...sample};
}

function lengths({a,b,c}:Face) {
  return [a.distanceTo(b),b.distanceTo(c),c.distanceTo(a)];
}

// A sharp local strain can be hidden by a good total volume. Ignore very
// short reference edges (<0.1 mm) and tiny reference faces (<0.01 mm²).
export function strain(surface:Surface) {
  const u=new Vector3(), v=new Vector3();
  const area = ({a,b,c}:Face)=>u.subVectors(b,a).cross(v.subVectors(c,a)).length()/2;
  const rest = surface.faces.map(f=>({lengths:lengths(f),area:area(f)}));
  return ()=>{
    let stretch=0, ratio=Infinity, longest=-1, smallest=-1;
    for (const f of surface.faces) {
      const base = rest[f.index], current = lengths(f);
      for (let j=0;j<3;j++) {
        if (base.lengths[j]<.0001) continue;
        const length = current[j]/base.lengths[j];
        if (length>stretch) { stretch=length; longest=f.index; }
      }
      if (base.area>=1e-8) {
        const r = area(f)/base.area;
        if (r<ratio) { ratio=r; smallest=f.index; }
      }
    }
    function measure(value:number,index:number) {
      if (index<0) throw Error('No usable faces '+surface.mesh.name);
      const {a,b,c} = surface.faces[index];
      return {value,faces:[index],pointMm:a.clone().add(b).add(c).multiplyScalar(1000/3).toArray()};
    }
    return {stretch:measure(stretch,longest),collapse:measure(1-ratio,smallest)};
  };
}
