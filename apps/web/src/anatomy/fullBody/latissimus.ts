import { BufferGeometry, MathUtils, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { PullArm } from './pullArms';

// Original illustrative sheet fitted around the posterior rib cage (mm).
// Each rib of the surface runs from the medial edge to the lateral fold.
// The last rows converge on the humerus. This muscle is absent from the GLBs.
const rows = [
  [8,902,-4, 87,878,-13, 3],
  [6,952,9, 102,934,27, 5],
  [5,1005,20, 114,996,47, 7],
  [5,1063,6, 128,1060,52, 9],
  [5,1114,-5, 142,1124,49, 10],
  [7,1164,-9, 151,1176,47, 10],
  [60,1200,-12, 159,1200,54, 8],

];
const count = 32, steps = 4, levels = 9*steps+1;
// Interpolate the sections once. A monotone slope keeps the folded edge
// inside its two neighbours even near the narrow insertion.
const sections = Array.from({length:levels},(_,k)=>{
  if (k>6*steps) return rows[6];
  const j = Math.min(rows.length-2,Math.floor(k/steps)), t = k/steps-j;
  const slope = (a:number,b:number)=>a*b>0 ? 2*a*b/(a+b) : 0;
  return rows[j].map((a,i)=>{
    const b = rows[j+1][i], d = b-a;
    const m = j ? slope(a-rows[j-1][i],d) : d;
    const n = rows[j+2] ? slope(d,rows[j+2][i]-b) : d;
    return a+d*t+t*(1-t)*((1-t)*(m-d)+t*(d-n));
  });
});
const label = '넓은등근';
export function addLats(model:Group) {
  for (const side of ['left','right']) {
    const geometry = new BufferGeometry(), indices:number[] = [];
    const position = new Float32BufferAttribute(new Float32Array(count*levels*3),3);
    geometry.setAttribute('position',position);
    for (let j=0;j<levels-1;j++) for (let i=0;i<count;i++) {
      const a=j*count+i,b=j*count+(i+1)%count;
      indices.push(a,b,b+count,a,b+count,a+count);
    }
    for (let i=1;i<count-1;i++) {
      const end = count*(levels-1);
      indices.push(0,i+1,i,end,end+i,end+i+1);
    }
    if (side==='left') indices.reverse();
    geometry.setIndex(indices);
    const mesh = new Mesh(geometry,new MeshStandardMaterial());
    mesh.name = 'latissimus-'+side;
    mesh.userData = {label,side,area:'upper-back',layer:'muscle',en:side+' latissimus dorsi'};
    shape(mesh);
    model.add(mesh);
  }
}

function shape(mesh:Mesh,arm?:PullArm) {
  const sign = mesh.userData.side==='left' ? 1 : -1;

  const p = mesh.geometry.getAttribute('position');
  const point = new Vector3();
  const tip = new Vector3(sign*.1725,1.24952,.075481);
  if (arm) tip.applyMatrix4(arm.upper);
  const rise = tip.y-1.25;
  const thickness = 1/(1+.94*rise);
  sections.forEach(([x,y,z,u,v,w,r],k)=>{
    const j = k/steps;
    for (let i=0;i<count;i++) {
      const angle = 2*Math.PI*i/count;
      const t = .5-.5*Math.cos(angle);
      // Curve the broad lower fibres around the flank.
      const bow = 4*t*(1-t)*(4+9*Math.min(j,1))*(1-MathUtils.smoothstep(j,5,6));
      point.set(sign*(x+(u-x)*t),y+(v-y)*t,z+(w-z)*t*t-bow-r*thickness*Math.sin(angle)).multiplyScalar(.001);
      if (j>6) {
        // Horizontal cross-sections remain ordered as the humerus rotates.
        // Narrow the fold behind the shoulder before it meets the arm.
        const a = (j-6)/3, b = 1-a;
        const xStart = .060+.099*t, zStart = -.012+.066*t*t;
        const dx = tip.x*sign-.011*(1-t);
        const dz = tip.z+.003*(1-t);
        point.set(sign*(b*b*xStart+2*a*b*(.142+.017*t-.065*MathUtils.smoothstep(rise,.06,.15))+a*a*dx),
          1.2+(tip.y-1.2)*a,
          b*b*zStart+2*a*b*(.032+.014*t+.088*MathUtils.smoothstep(rise,.05,.135))+a*a*dz-(.008*b+.001*a)*thickness*Math.sin(angle));
      }
      p.setXYZ(k*count+i,point.x,point.y,point.z);
    }
  });
  p.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
}

export function bindLats(meshes:Mesh[]) {
  const lats = meshes.filter(m=>m.userData.label===label);
  return (pose:{left:PullArm;right:PullArm})=>{
    for (const mesh of lats) shape(mesh,mesh.userData.side==='left'?pose.left:pose.right);
  };
}
