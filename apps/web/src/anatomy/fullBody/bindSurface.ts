import { Box3, Vector3, type Matrix4, type Mesh } from 'three';

// The rig owns the matrices and updates them in place before each draw.
// Points and offsets are in local metres. A rigid surface samples its centre once.
type Influence = { start:Matrix4; end?:Matrix4; mix?:number };
type Binding = {
  rigid:boolean;
  sample:(point:Vector3)=>Influence;
  offset?:(point:Vector3)=>Vector3|undefined;
};
type Group = { start:Matrix4; end:Matrix4; indices:number[]; amounts:number[] };

export function bindSurface(mesh:Mesh,{rigid,sample,offset}:Binding) {
  const geometry = mesh.geometry;
  const pos = geometry.getAttribute('position');
  if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  geometry.computeBoundingSphere();
  const point = new Vector3();
  const pairs = new Map<Matrix4,Map<Matrix4,Group>>();
  const groups:Group[] = [];
  const offsets:Vector3[] = [];
  for (let i=0; i<(rigid ? 1 : pos.count); i++) {
    if (rigid) point.copy(geometry.boundingSphere!.center);
    else point.fromBufferAttribute(pos,i);
    const delta = !rigid && offset?.(point);
    if (delta) offsets[i] = delta;
    const {start,end=start,mix=0} = sample(point);
    if (!Number.isFinite(mix) || mix<0 || mix>1 || (rigid && mix!==0)) {
      throw new Error('Invalid surface blend');
    }
    let ends = pairs.get(start);
    if (!ends) pairs.set(start,ends=new Map());
    let group = ends.get(end);
    if (!group) {
      group = {start,end,indices:[],amounts:[]};
      ends.set(end,group);
      groups.push(group);
    }
    group.indices.push(i);
    group.amounts.push(mix);
  }
  mesh.matrixAutoUpdate = false;
  if (!offsets.length && groups.length===1 && groups[0].amounts.every(w=>w===0)) {
    const {start} = groups[0];
    return () => {
      mesh.matrix.copy(start);
      mesh.matrixWorldNeedsUpdate = true;
    };
  }
  // Always start from rest, including after a seek or a jump across the loop.
  const bounds = geometry.boundingBox = new Box3();
  const rest = pos.clone(), normals = normal.clone(), other = new Vector3();
  return (shape=0) => {
    bounds.makeEmpty();
    for (const group of groups) {
      for (let j=0; j<group.indices.length; j++) {
        const i = group.indices[j], w = group.amounts[j];
        point.fromBufferAttribute(rest,i);
        if (offsets[i]) point.addScaledVector(offsets[i],shape);
        if (w) other.copy(point).applyMatrix4(group.end);
        point.applyMatrix4(group.start);
        if (w) point.lerp(other,w);
        pos.setXYZ(i,point.x,point.y,point.z);
        bounds.expandByPoint(point);
        if (!offsets.length) {
          point.fromBufferAttribute(normals,i).transformDirection(group.start);
          if (w) {
            other.fromBufferAttribute(normals,i).transformDirection(group.end);
            point.lerp(other,w).normalize();
          }
          normal.setXYZ(i,point.x,point.y,point.z);
        }
      }
    }
    if (offsets.length) geometry.computeVertexNormals();
    pos.needsUpdate = normal.needsUpdate = true;
    bounds.expandByScalar(1e-6).getBoundingSphere(geometry.boundingSphere!);
  };
}
