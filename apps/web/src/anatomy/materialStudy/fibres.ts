import { BufferAttribute, MathUtils, type Mesh } from 'three';
import { latLayout } from '../fullBody/latissimus';
import { teresLayout } from '../fullBody/teresMajor';

const smooth = MathUtils.smoothstep;

// Paint coordinates in the neutral atlas, before animating. These guides
// describe illustration strokes, not measured tracts or attachment areas.
export function fibreField(mesh:Mesh) {
  const p = mesh.geometry.getAttribute('position');
  const {label,area} = mesh.userData;
  const field = new BufferAttribute(new Float32Array(p.count*3),3);
  // Only long limb strokes need neutral bounds. A static box on the
  // generated lats would reject hits outside their rest shape when flexed.
  const limb=['upper-arm','forearm','thigh','calf'].includes(area);
  if (limb) mesh.geometry.computeBoundingBox();
  const box = limb ? mesh.geometry.boundingBox : null;
  const base = box ? box.min.y*1000 : 0;
  const span = box ? (box.max.y-box.min.y)*1000 : 0;
  for (let i=0;i<p.count;i++) {
    const x = Math.abs(p.getX(i))*1000, y = p.getY(i)*1000, z = p.getZ(i)*1000;
    let u=x+.47*z, v=y, pale=0;
    if (mesh.name.startsWith('latissimus-')) {
      const {count,throat,fold,junction} = latLayout;
      const row=Math.floor(i/count), t=.5-.5*Math.cos(2*Math.PI*i/count);
      // The broad fan converges toward the fold. Continue the pattern along
      // the swept rings instead of projecting across the moving upper arm.
      const s=smooth(row,throat-5,fold);
      u = (1-s)*(x-151+(1200-y)*.31)*235/(146+Math.max(0,1200-y)*.61)+s*(t-1)*107;
      v = (1-s)*(y+.24*x)+s*(1240+5*(row-throat));
      pale = Math.max(smooth(row,junction-5,junction+2),
        (1-smooth(x,7,28+Math.max(0,1100-y)*.27))*(1-s),
        .9*(1-smooth(row,0,4)));
    } else if (label==='큰원근') {
      const count=teresLayout.origin.length/2;
      const last=teresLayout.count/count-3;
      const row=Math.floor(i/count);
      const r=row>last ? (row===last+1 ? 0 : last) : row;
      u=22*Math.cos(2*Math.PI*i/count); v=4*r;
      pale=Math.max(1-smooth(r,0,6),smooth(r,last-9,last-2));
    } else if (label.startsWith('등세모근')) {
      const dy = y-1345;
      const slope=label.endsWith('위부분') ? -.8 : label.endsWith('아래부분') ? .96 : 0;
      u=(dy-slope*x)*160/Math.max(32,225-x); v=x+.3*dy*slope;
      pale=Math.max(1-smooth(x,3,20+10*smooth(Math.abs(dy),44,137)),smooth(x,102,138))*.94;
    } else if (label.startsWith('어깨세모근')) {
      u=z+.28*(x-175)+.10*(y-1260); v=y;
      pale=.8*Math.max(1-smooth(y,1204,1244),smooth(y,1334,1362));
    } else if (label.startsWith('큰가슴근')) {
      u=(y-1256)*170/Math.max(32,260-x)+.22*z; v=x;
      pale=Math.max(1-smooth(x,9,38),smooth(x,140,176));
    } else if (area==='upper-back' || label==='가시아래근' || label==='작은원근') {
      u=y-.26*x+.2*z; v=x;
      if (label==='가시아래근' || label==='작은원근') pale=smooth(x,123,156);
    } else if (label==='배바깥빗근') {
      u=y-.9*x; v=x+y;
    } else if (limb) {
      u=x+.64*z+.16*y;
      const t=(y-base)/Math.max(1,span);
      pale=.86*Math.max(1-smooth(t,.05,.28),smooth(t,.75,.97));
    }
    field.setXYZ(i,u,v,pale);
  }
  return field;
}
