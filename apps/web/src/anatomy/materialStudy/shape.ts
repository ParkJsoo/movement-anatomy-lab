import { MathUtils, type Mesh } from 'three';
import { cycle } from '../fullBody/cycle';
import { bindSheet, loft } from '../fullBody/backSheet';
import { pullArms } from '../fullBody/pullArms';
import { bindLats, latLayout } from '../fullBody/latissimus';

const smooth=MathUtils.smoothstep;
const {count,fold,junction}=latLayout;
const rings=Array.from({length:count},(_,i)=>{
  const angle=i*2*Math.PI/count;
  return {across:.5-.5*Math.cos(angle),normal:Math.sin(angle)};
});

// Apply to the freshly posed rings only. Coordinates are mirrored atlas mm.
// Leave the wrap onto the humerus and its pinned footprint to the shared rig.
function shapeLat(mesh:Mesh,phase:number,straight:boolean) {
  const p=mesh.geometry.getAttribute('position');
  const side=mesh.userData.side==='left' ? 1 : -1;
  const pull=cycle(phase)*(straight ? .19 : 1);
  for (let k=0;k<junction;k++) {
    const lumbar=1-smooth(k,0,9);
    const fan=smooth(k,4,18)*(1-smooth(k,24,fold+6));
    for (let i=0;i<count;i++) {
      const id=k*count+i;
      const {across:t,normal:n}=rings[i];
      const x=side*p.getX(id)*1000, y=p.getY(id)*1000, z=p.getZ(id)*1000;
      // The lower border sweeps up from a narrow midline to the iliac crest.
      const base=(1-t)*(1-smooth(k,16,21));
      const waist=smooth(k,0,5)*(1-smooth(k,8,16));
      let u=x-base*(6-2.2*smooth(k,0,5))+t*(11*waist-9*lumbar);
      let v=y+lumbar*(-40+81*t);
      let w=z+lumbar*(-15+24*t)-waist*(11+9*t);
      // Smoothly distribute shortening from the moving axilla into the
      // thoracic fan. The medial seam and lower edge remain stationary.
      const spread=fan*t;
      u+=spread*(7+7*pull);
      const flank=smooth(k,10,19)*(1-smooth(k,19,26));
      u+=flank*t*t*(23-6*pull);
      v-=flank*t*t*(9-4*pull);
      v+=spread*(15-19*pull);
      w-=fan*(7+7*pull)*t*(2-t);
      w-=fan*n*(4.2-.4*pull)*(1-.35*smooth(k,20,31));
      // Cover the lower angle of the scapula and round the fold. Fade
      // anteriorly before the sheet winds around the teres major.
      const blade=smooth(y,1095,1210)*(1-smooth(z,0,78))*(1-smooth(k,fold+3,junction-3));
      const arc=smooth(x,18,173);
      v+=blade*(18+44*arc-11*pull);
      u+=blade*arc*arc*(12+5*pull);
      // Round the lateral edge where it rolls forward.
      const roll=smooth(y,1110,1190)*smooth(z,14,58)*(1-smooth(k,fold-6,fold+3));
      u-=roll*3*t;
      u+=blade*(4+11*arc)*(1-t);
      // Extend the thin medial edge up the back without pulling out
      // the adjoining layers or displacing the insertion.
      v+=blade*(1-t)*(1-smooth(x,58,155))*(14+10*pull);
      w-=blade*(10+16*arc);
      p.setXYZ(id,side*u*.001,v*.001,w*.001);
    }
  }
  // Smooth the long strokes at the bend, never across the thin sheet.
  for (let i=0;i<count;i++) {
    for (let axis=0;axis<3;axis++) {
      let prev=p.getComponent(14*count+i,axis);
      for (let k=15;k<fold+9;k++) {
        const id=k*count+i;
        const here=p.getComponent(id,axis);
        const weight=smooth(k,14,22)*(1-smooth(k,fold,fold+9));
        p.setComponent(id,axis,here+.25*weight*(prev+p.getComponent(id+count,axis)-2*here));
        prev=here;
      }
    }
  }
}

function refresh(mesh:Mesh) {
  const g=mesh.geometry;
  g.getAttribute('position').needsUpdate=true;
  g.computeVertexNormals();
  if (g.boundingBox) g.computeBoundingBox();
  g.computeBoundingSphere();
}

// Limit sliding along the spine in the overhead pose. The lateral edge
// still follows the scapula. Only correct drift from the neutral atlas.
function spine(mesh:Mesh) {
  const p=mesh.geometry.getAttribute('position');
  // The neutral surface crosses the midline by up to 3.09 mm here.
  const offset=mesh.userData.side==='left' ? .0034 : -.0034;
  const points:{i:number;x:number;weight:number}[]=[];
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i);
    const weight=(1-smooth(Math.abs(x),.007,.059))*smooth(y,1.15,1.23);
    if (weight>0) points.push({i,x:x+offset,weight});
  }
  return ()=>{
    for (const {i,x,weight} of points) p.setX(i,MathUtils.lerp(p.getX(i),x,weight));
    refresh(mesh);
  };
}

// A pair of opposite Laplacian passes suppresses sharp bends without
// uniformly shrinking the deltoid. Exclude both attachment regions using
// the same longitudinal coordinate as the original shoulder binding.
function deltoid(mesh:Mesh) {
  const g=mesh.geometry, p=g.getAttribute('position');
  // Atlas normals split vertices at creases. Use a common stencil for
  // every copy of a position to keep the surface closed across those seams.
  const canonical=new Map<string,number>();
  const ids=Array.from({length:p.count},(_,i)=>{
    const key=[p.getX(i),p.getY(i),p.getZ(i)].join(',');
    if (!canonical.has(key)) canonical.set(key,i);
    return canonical.get(key)!;
  });
  const neighbours=Array.from({length:p.count},()=>new Set<number>());
  const faces=g.index!;
  for (let i=0;i<faces.count;i+=3) for (let j=0;j<3;j++) {
    const a=ids[faces.getX(i+j)], b=ids[faces.getX(i+(j+1)%3)];
    neighbours[a].add(b);
    neighbours[b].add(a);
  }
  const weights=ids.map((id,i)=>{
    const s=Math.abs(p.getX(i))-p.getY(i);
    const weight=smooth(s,-1.162,-1.135)*(1-smooth(s,-1.092,-1.062));
    return {i,weight,near:[...neighbours[id]]};
  }).filter(a=>a.weight && a.near.length);
  const temp=new Float32Array(p.count*3);
  function pass(scale:number) {
    for (const {i,weight,near} of weights) {
      let x=0,y=0,z=0;
      for (const j of near) {x+=p.getX(j);y+=p.getY(j);z+=p.getZ(j);}
      temp[i*3]=MathUtils.lerp(p.getX(i),x/near.length,scale*weight);
      temp[i*3+1]=MathUtils.lerp(p.getY(i),y/near.length,scale*weight);
      temp[i*3+2]=MathUtils.lerp(p.getZ(i),z/near.length,scale*weight);
    }
    for (const {i} of weights) p.setXYZ(i,temp[i*3],temp[i*3+1],temp[i*3+2]);
  }
  return ()=>{
    for (let iteration=0;iteration<2;iteration++) {pass(.35);pass(-.39);}
    refresh(mesh);
  };
}

// Prepare the socket once at full hang, regardless of the first frame
// requested by the player. Never use a previously displayed pose as rest.
export function bindBackShape(meshes:Mesh[]) {
  const lats=meshes.filter(m=>m.name.startsWith('latissimus-'));
  const sheets=lats.map(mesh=>{
    const copy=mesh.clone();
    copy.geometry=mesh.geometry.clone();
    bindLats([copy])(pullArms(0));
    shapeLat(copy,0,false);
    const rest=loft(copy.geometry.attributes.position.array as Float32Array,mesh.userData.side==='left'?1:-1);
    copy.geometry.dispose();
    return bindSheet(mesh,rest);
  });
  const blades=meshes.filter(m=>m.userData.label==='등세모근 아래부분').map(spine);
  return (phase:number,enabled:boolean)=>{
    const depth=enabled ? cycle(phase) : undefined;
    for (const [i,mesh] of lats.entries()) {
      if (enabled) shapeLat(mesh,phase,false);
      sheets[i](depth);
      if (enabled) refresh(mesh);
    }
    if (enabled) for (const update of blades) update();
  };
}

export function bindStudyShape(meshes:Mesh[]) {
  const lats=meshes.filter(m=>m.name.startsWith('latissimus-'));
  const blades=meshes.filter(m=>m.userData.label==='등세모근 아래부분').map(spine);
  const shoulders=meshes.filter(m=>/^어깨세모근 (가시|봉우리)부분$/.test(m.userData.label)).map(deltoid);
  return (phase:number,straight:boolean)=>{
    for (const lat of lats) {
      shapeLat(lat,phase,straight);
      refresh(lat);
    }
    for (const update of blades) update();
    for (const update of shoulders) update();
  };
}
