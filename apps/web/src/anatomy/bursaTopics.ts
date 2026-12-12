import * as T from 'three';
import type { Condition } from './conditions';

const context = '점액낭은 뼈와 주변 조직 사이의 마찰을 줄이는 얇은 주머니입니다.';
export const bursaTopics: Condition[] = [
  {
    id:'olecranon', title:'팔꿈치 점액낭염', area:'elbow', location:'팔꿈치 뒤 · 팔꿈치머리',
    structures:['FJ3368','FJ3349','FJ3391'], highlight:'FJ3391', overlay:'팔꿈치머리 점액낭',
    target:[-208,1035,46], direction:[-1,0.13,-1], detailDirection:[-1,0,-0.4], span:148, detail:52,
    mechanism: context+' 팔꿈치를 오래 괴거나 팔꿈치 끝을 부딪히면 자뼈 끝과 피부 사이의 주머니에 액체가 찰 수 있습니다. 감염도 원인이 될 수 있습니다.',
    symptom:'팔꿈치 끝이 부풀고, 팔을 굽히거나 그곳에 압력이 가해질 때 아플 수 있습니다.',
    steps:['아래팔의 자뼈에서 팔꿈치 뒤로 튀어나온 끝을 찾으세요.', '자뼈 끝과 피부 사이에 놓이는 주황색 주머니입니다. 피부는 생략했습니다.', '주머니가 팔꿈치 뒤로 부풉니다. 뼈의 크기는 그대로입니다.'],
    contrast:['자뼈 뒤로 납작한 주머니가 보입니다.', '팔꿈치 끝에서 주머니가 뒤로 부푼 예입니다.'],
    source:'https://orthoinfo.aaos.org/en/diseases--conditions/elbow-olecranon-bursitis/',
  },
  {
    id:'prepatellar', title:'무릎뼈 앞 점액낭염', area:'knee', location:'무릎 앞 · 무릎뼈 겉면',
    structures:['FJ3381','FJ3365','FJ3387','FJ3366'], highlight:'FJ3381', overlay:'무릎뼈 앞 점액낭',
    target:[-82,383,123], direction:[-0.7,0,1], detailDirection:[-1,0,0.43], span:164, detail:68,
    mechanism: context+' 오래 무릎을 꿇거나 무릎 앞을 부딪히면 무릎뼈와 피부 사이의 주머니에 액체가 찰 수 있습니다. 감염이 원인인 경우도 있습니다.',
    symptom:'무릎뼈 바로 앞이 붓고 따뜻하거나 누를 때 아플 수 있습니다.',
    steps:['무릎 앞쪽의 작은 무릎뼈를 찾으세요.', '무릎뼈 앞면을 덮는 주황색 주머니를 옆에서 봅니다. 피부는 생략했습니다.', '무릎뼈 앞쪽으로 주머니가 부푸는 모습입니다. 무릎힘줄병증 예시에서 본 무릎뼈 아래와 위치를 비교하세요.'],
    contrast:['무릎뼈 앞에 얇은 주머니가 있습니다.', '같은 뼈 앞쪽의 주머니가 두꺼워 보입니다.'],
    source:'https://orthoinfo.aaos.org/en/diseases--conditions/prepatellar-kneecap-bursitis/',
  },
  {
    id:'trochanteric', title:'큰돌기 점액낭염', area:'hip', location:'엉덩관절 바깥쪽 · 넙다리뼈 큰돌기',
    structures:['FJ3152','FJ3365','FJ3393'], highlight:'FJ3365', overlay:'큰돌기 점액낭',
    target:[-150,784,74], direction:[-1,0,1], detailDirection:[-0.48,0,1], span:236, detail:86,
    mechanism: context+' 넙다리뼈 바깥쪽의 큰돌기를 덮는 점액낭에 염증이 생길 수 있습니다. 엉덩이 옆이 아픈 원인은 이 밖에도 여러 가지입니다.',
    symptom:'엉덩이 바깥쪽이 아프고, 아픈 쪽으로 누울 때 통증이 심해질 수 있습니다.',
    steps:['골반 옆에서 넙다리뼈 위쪽이 바깥으로 돌출된 곳을 보세요.', '큰돌기를 덮는 주황색 주머니를 보세요. 바깥쪽 근육과 막은 생략했습니다.', '큰돌기 바깥으로 주머니가 부푸는 예입니다. 관절 안쪽과 위치를 구별하세요.'],
    contrast:['큰돌기 바깥에 얇은 주머니가 있습니다.', '주머니가 허벅지 바깥쪽으로 부푼 예입니다.'],
    source:'https://orthoinfo.aaos.org/en/diseases--conditions/hip-bursitis/',
  },
];

// Cubic fits to the outer bone surface in body.glb (atlas mm). The depth
// axis points outwards. Width, outline and fluid volume are illustrative.
const sites = {
  prepatellar: { center:[-82,383], radii:[14,12], rise:10,
    z:[122.307,-0.044,4.224,-2.184,-3.843,-1.497,0.017,-2.975,-1.982,-0.101] },
  olecranon: { center:[-207.8,1036], radii:[7.5,12], rise:9,
    z:[-44.075,-0.275,0.089,-2.991,-4.14,0.954,-0.075,-1.672,-2.102,1.3] },
  trochanteric: { center:[73.4,784], radii:[10,17], rise:10,
    z:[151.537,1.308,-0.142,-4.601,-6.464,-0.102,-3.257,1.742,1.145,1.645] },
};
export function bursaShape(id: string) {
  if (id!=='olecranon' && id!=='trochanteric' && id!=='prepatellar') return;
  const {center,radii,rise,z} = sites[id];
  const group = new T.Group();
  const material = new T.MeshStandardMaterial({color:0xf09238,side:T.DoubleSide,roughness:0.68});
  const ring=48, rows=24;
  const geometry = new T.BufferGeometry();
  const position = new T.Float32BufferAttribute(new Float32Array(((rows-1)*ring+2)*3),3);
  const indices:number[]=[];
  const index = (i:number,j:number) => i===0 ? 0 : i===rows ? position.count-1 : 1+(i-1)*ring+j%ring;
  for (let i=0;i<rows;i++) for (let j=0;j<ring;j++) {
    const a=index(i,j), b=index(i,j+1), c=index(i+1,j+1), d=index(i+1,j);
    if (i>0) indices.push(a,b,d);
    if (i<rows-1) indices.push(b,c,d);
  }
  geometry.setAttribute('position',position);
  geometry.setIndex(indices);
  group.add(new T.Mesh(geometry,material));
  // Keep the bone-facing sheet fixed. The free wall expands away from it.
  function update(t:number) {
    for (let i=0;i<=rows;i++) {
      const r=Math.sin(i*Math.PI/rows), n=Math.cos(i*Math.PI/rows);
      for (let j=0;j<(i===0||i===rows ? 1 : ring);j++) {
        const angle=j*2*Math.PI/ring;
        const v=r*Math.sin(angle), u=r*Math.cos(angle)*(0.93+0.06*v);
        const x=center[0]+radii[0]*u, y=center[1]+radii[1]*v;
        const base=z[0]+z[1]*u+z[2]*v+z[3]*u*u+z[4]*v*v+z[5]*u*v+
          z[6]*u**3+z[7]*v**3+z[8]*u*v*v+z[9]*v*u*u;
        const depth=base+0.85*(1+n)+rise*t*Math.max(0,n)**2;
        if (id==='trochanteric') position.setXYZ(index(i,j),-depth,y,x);
        else position.setXYZ(index(i,j),x,y,id==='olecranon' ? -depth : depth);
      }
    }
    position.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  return {group,update,dispose(){geometry.dispose();material.dispose();}};
}
