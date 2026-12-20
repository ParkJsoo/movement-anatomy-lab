import { MathUtils, type Mesh, type TypedArray } from 'three';
import { latLayout } from './latissimus';

const {count,fold}=latLayout;
const stride=count*3;
const smooth=MathUtils.smoothstep;
const bell=(a:number,w:number)=>Math.exp(-((a/w)**2));
const ring=Array.from({length:count},(_,i)=>{
  const angle=2*Math.PI*i/count;
  return {t:.5-.5*Math.cos(angle),n:Math.sin(angle)};
});

// The medial and lateral edges, camber and half-thickness of each guide
// section in the mirrored torso frame (mm). The final guide is the arm wrap.
const profiles=[
  [2,863,-23,  88,923,-4,   1,1.65],
  [2,944,-7,  108,962,16,  12,3],
  [2,1012,9,  119,997,31,  16,4.8],
  [2,1071,0,  135,1044,34, 17,6],
  [3,1134,-14,148,1082,38, 18,7],
  [20,1190,-29,159,1119,35,22,8.2],
  [79,1224,-32,170,1154,28,21,8.4],
  [137,1246,-22,180,1184,28,16,7.5],
  [172,1251,15,186,1200,44,6,5.6],
];

function section([x,y,z,u,b,c,bow,r]:number[],k:number) {
  const l=smooth(k,0,5), h=smooth(k,20,34);
  return ring.flatMap(({t,n})=>{
    const wide=4*t*(1-t);
    return [
      x+(u-x)*t+wide*l*(3+4*h)+n*r*h,
      y+(b-y)*t+(k ? wide*(5*smooth(k,9,19)+9*bell(k,4))+n*r*h*.34 : 0),
      z+(c-z)*t*(1-l*.62*(1-t))-wide*bow-n*r*(1-.5*h)
        -Math.max(n,0)**2*bell(k-15,9)*(2.8+1.8*Math.cos((t+.012*k)*16)),
    ];
  });
}

// Loft once per side from the hanging wrap. Preserve its tangent at the
// join and smooth only interior rings along the six edges of each vertex.
export function loft(wrap:Float32Array,side:number) {
  const rest=wrap.slice();
  const guides=profiles.map((q,i)=>section(q,4*i));
  const socket=Array.from(wrap.subarray(fold*stride,(fold+1)*stride),(v,i)=>v*1000*(i%3===0?side:1));
  guides.push(socket);
  const slopes=guides.map((row,k)=>row.map((v,i)=>{
    if (!k) return guides[1][i]-v;
    if (k===profiles.length) return 2.45*(wrap[(fold+1)*stride+i]*1000*(i%3===0?side:1)-v);
    return (guides[k+1][i]-guides[k-1][i])*.5;
  }));
  for (let row=0;row<fold;row++) {
    const k=Math.floor(row/4),a=row/4-k;
    for (let i=0;i<stride;i++) {
      const v=MathUtils.lerp(guides[k][i],guides[k+1][i],smooth(a,0,1))
        +a*(1-a)*((1-a)*slopes[k][i]-a*slopes[k+1][i]);
      rest[row*stride+i]=v*.001*(i%3===0?side:1);
    }
  }
  const prev=rest.slice(0,(fold+1)*stride);
  for (let pass=0;pass<3;pass++) {
    prev.set(rest.subarray(0,prev.length));
    for (let k=1;k<fold;k++) {
      const weight=.18*smooth(k,0,4)*smooth(fold-k,0,3);
      for (let j=k*stride;j<(k+1)*stride;j++) {
        const left=j+(j%stride<3?stride-3:-3);
        const right=j+(j%stride>=stride-3?3-stride:3);
        const sum=prev[left]+prev[right]+prev[j-stride]+prev[j+stride]+prev[left-stride]+prev[right+stride];
        rest[j]=MathUtils.lerp(prev[j],sum/6,weight);
      }
    }
  }
  return rest;
}

function signedVolume6(p:Float32Array,faces:TypedArray) {
  let sum=0;
  for (let i=0;i<faces.length;i+=3) {
    const a=3*faces[i],b=3*faces[i+1],c=3*faces[i+2];
    sum+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);
  }
  return sum;
}

export function bindSheet(mesh:Mesh,rest:Float32Array) {
  const g=mesh.geometry,faces=g.index!.array;
  const side=mesh.userData.side==='left'?1:-1;
  const ref=signedVolume6(rest,faces);
  // The renderer attaches paint coordinates after binding has replaced
  // the upper-arm geometry. Capture them at the first displayed frame.
  let fields:ReturnType<typeof prepare> | undefined;
  function prepare() {
    const fibre=g.getAttribute('fibre');
    if (!fibre) return;
    const fan=fibre.clone();
    for (let i=0;i<fold*count;i++) {
      const k=Math.floor(i/count), {t}=ring[i%count];
      const x=Math.abs(rest[3*i]*1000),y=rest[3*i+1]*1000;
      const roll=smooth(k,17,35);
      const u=Math.atan2(x-183,Math.hypot(24,1268-y))*160;
      const v=1320-Math.hypot(183-x,1255-y);
      const tendon=(1-smooth(x,6,30+Math.max(0,1115-y)*.33))*(1-smooth(k,15,22));
      fan.setXYZ(i,MathUtils.lerp(u,(t-1)*107,roll),MathUtils.lerp(v,1240+5*(k-24),roll),
        Math.max(.92*tendon,.86*(1-smooth(k,.5,4))));
    }
    return {fan,fibre};
  }
  const travel=Array.from({length:fold*count},(_,i)=>{
    const k=Math.floor(i/count), {t,n}=ring[i%count];
    const fall=smooth(k,4,21)*(1-smooth(k,25,36));
    const outer=Math.max(n,0);
    return {
      blend:smooth(k,27,36),
      dx:side*fall*(12*t-8*(1-t)*smooth(k,16,21)),
      dy:fall*(-19*t-7),
      dz:-fall*(7+1.5*outer)+(k===0 ? 0 : 3*bell(k-13,6)*outer),
      thickness:.001*smooth(k,1,8)*(1-smooth(k,20,27))*outer,
    };
  });
  const temp=rest.slice();
  return (depth:number|undefined)=>{
    fields ??= prepare();
    if (fields) g.setAttribute('fibre',depth===undefined?fields.fibre:fields.fan);
    if (depth===undefined) return;
    const p=g.attributes.position.array as Float32Array;
    // Start from the fixed fan, blending in only the moving socket's travel.
    for (let i=0;i<travel.length;i++) {
      const {blend,dx,dy,dz}=travel[i], j=3*i,h=fold*stride+3*(i%count);
      p[j]=rest[j]+.001*dx*depth+blend*(p[h]-rest[h]);
      p[j+1]=rest[j+1]+.001*dy*depth+blend*(p[h+1]-rest[h+1]);
      p[j+2]=rest[j+2]+.001*dz*depth+blend*(p[h+2]-rest[h+2]);
    }
    // Roll into the axilla without modifying the distal route or footprint.
    for (let k=23;k<42;k++) {
      const w=.001*smooth(k,23,32)*(1-smooth(k,36,42))*depth;
      for (let i=0;i<count;i++) {
        const j=k*stride+3*i, medial=1-ring[i].t;
        p[j]-=w*3*side;
        p[j+1]+=w*(3-14*smooth(k,30,36))*medial;
        p[j+2]+=w*(3+13*bell(k-33,2.75))*medial;
      }
    }
    // Volume is linear in Z. Probe a 1 mm change on the back face and
    // solve for the required thickness, bounded to four times that change.
    const volume=signedVolume6(p,faces);
    temp.set(p);
    for (let i=0;i<27*count;i++) temp[3*i+2]-=travel[i].thickness;
    const delta=signedVolume6(temp,faces)-volume;
    const amount=delta ? MathUtils.clamp((ref-volume)/delta,-4,4) : 0;
    for (let j=2;j<27*stride;j+=3) p[j]+=amount*(temp[j]-p[j]);
  };
}
