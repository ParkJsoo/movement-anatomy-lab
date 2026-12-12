import * as T from 'three';
import type { Condition } from './conditions';

export const axialTopics: Condition[] = [
  {
    id: 'cuff', title: '회전근개 손상', area: 'shoulder', location: '어깨 위쪽 · 가시위근(극상근) 힘줄',
    structures: ['FJ3384','FJ3368','FJ1506'], highlight: 'FJ3368', hide: ['FJ1506'],
    target: [-172,1336,79], direction: [-0.45,0.52,1], detailDirection: [-0.62,1,0.56], span: 160, detail: 39,
    overlay: '가시위근 힘줄', contrast: ['힘줄 표면이 위팔뼈까지 이어집니다.', '겉면은 파였지만 깊은 층은 붙어 있습니다.'],
    mechanism: '회전근개는 어깨를 안정시키는 네 근육과 그 힘줄입니다. 나이가 들면서 힘줄이 약해지거나 넘어지면서 다칠 수 있습니다. 여기서는 가시위근 힘줄의 부분 파열을 봅니다.',
    symptom: '팔을 들 때 아프거나 힘이 빠질 수 있습니다. 파열이 있어도 통증이 없는 경우도 있습니다.',
    steps: [
      '어깨뼈 위에서 위팔뼈로 이어지는 가시위근을 찾으세요.',
      '근육을 숨기고 힘줄 끝을 확대했습니다. 위팔뼈 위에 붙는 주황색 띠를 보세요.',
      '힘줄 겉면에 홈이 생겼습니다. 옆으로 돌려 보면 홈 아래에서 위팔뼈로 이어지는 층이 남아 있습니다.',
    ],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/rotator-cuff-tears/',
    study: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5034019/',
  },
  {
    id: 'disc', title: '허리 추간판 탈출증', area: 'lower-back', location: '허리뼈 4·5번 사이 · 뒤쪽',
    structures: ['FJ3165','FJ3168'], highlight: 'FJ3168', hide: ['FJ3165'],
    target: [0,944,74], direction: [-1,0.1,0.12], detailDirection: [0,1,-0.14], span: 100, detail: 63,
    overlay: '척추사이원반', contrast: ['부드러운 수핵을 섬유륜이 둘러쌉니다.', '원반 뒤쪽 일부가 척추관 쪽으로 돌출합니다.'],
    mechanism: '척추사이원반(디스크)이 노화나 손상으로 약해지면 가운데 수핵이 바깥 섬유륜을 밀어 원반 일부가 튀어나올 수 있습니다. 주변 신경뿌리가 자극되면 다리에도 증상이 나타날 수 있습니다.',
    symptom: '허리 통증이나 다리로 뻗치는 통증, 저림이 생길 수 있습니다. 증상 없이 발견되기도 합니다.',
    steps: [
      '청록색 5번 허리뼈와 그 위 4번 허리뼈 사이의 원반을 찾으세요.',
      '4번 뼈를 숨기고 원반의 단면을 위에서 봅니다. 밝은 중심이 수핵, 둘레의 주황색 고리가 섬유륜입니다.',
      '원반 뒤쪽 일부가 뼈 안의 빈 공간인 척추관 쪽으로 튀어나옵니다. 신경과 압박 정도는 표시하지 않았습니다.',
    ],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/herniated-disk-in-the-lower-back/',
    study: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3756868/',
  },
];

// Y at the superior surface of the right humerus, sampled across the curved
// tendon bed on body.glb in mm. The tendon thickness and defect are illustrative.
const bed = [
  [1333.7,1335.4,1336.2,1336.3,1335.9],
  [1334.8,1336.0,1336.5,1336.4,1335.9],
  [1335.1,1336.1,1336.4,1336.2,1335.8],
  [1335.1,1335.9,1336.1,1335.9,1335.3],
  [1334.7,1335.3,1335.5,1335.4,1334.8],
  [1333.9,1334.8,1335.1,1334.9,1334.3],
  [1333.8,1334.7,1334.9,1334.6,1333.8],
  [1333.7,1334.6,1334.8,1334.4,1332.8],
  [1333.6,1334.4,1334.2,1333.3,1330.8],
  [1333.5,1333.8,1332.9,1330.9,1328.1],
];

function cuffSurface() {
  const geometry = new T.BoxGeometry(1,1,1,64,4,40);
  const p = geometry.getAttribute('position');
  const colors = new T.Float32BufferAttribute(new Float32Array(p.count*3),3);
  const loss = new Float32Array(p.count);
  const fiber = new T.Color(0xff9b3e);
  const defect = new T.Color(0x88320e);
  const shade = new T.Color();
  for (let i=0; i<p.count; i++) {
    const u = 0.5-p.getX(i), v = 2*p.getZ(i), depth = 0.5+p.getY(i);
    const path = u<=0.875 ? 8*u : 16*u-7;
    const row = Math.min(8,Math.floor(path)), col = Math.min(3,Math.floor(2+2*v));
    const sample = (r: number) => T.MathUtils.lerp(bed[r][col],bed[r][col+1],2+2*v-col);
    const base = T.MathUtils.lerp(sample(row),sample(row+1),path-row) + 0.35;
    const thickness = (4.6-4.15*u**5)*(1-0.38*v**8) + 0.12*Math.cos(10*Math.PI*v);
    const radius = ((u-0.69+v*0.05)/0.102)**2 + ((v-0.47)/0.84)**2;
    loss[i] = 0.78*Math.max(0,(depth-0.25)/0.75)*thickness*(1-T.MathUtils.smoothstep(radius,0.06,1.1));
    p.setXYZ(i,-159-23*u,base+depth*thickness,72+11*u+(7-2*u)*v);
    shade.copy(fiber).multiplyScalar(0.88+0.12*Math.cos(10*Math.PI*v));
    colors.setXYZ(i,shade.r,shade.g,shade.b);
  }
  const start = p.array.slice(), tint = colors.array.slice();
  geometry.setAttribute('color',colors);
  return { geometry, deform(change: number) {
    for (let i=0; i<p.count; i++) {
      const drop = change*loss[i];
      if (!loss[i]) continue;
      p.setY(i,start[3*i+1]-drop);
      shade.fromArray(tint,3*i).lerp(defect,Math.min(1,drop*0.65));
      colors.setXYZ(i,shade.r,shade.g,shade.b);
    }
    colors.needsUpdate = true;
  }};
}

// Axial section and side wall between the tilted L4 and L5 endplates.
// A focal posterior protrusion displaces the disc edge toward the canal.
function discSurface() {
  const geometry = new T.BufferGeometry();
  const sides = 128, rings = 24, levels = 16;
  const points: number[] = [], colors: number[] = [], indices: number[] = [], shift: number[] = [];
  function vertex(angle: number, r: number, h: number) {
    const x = -0.5+20*r*Math.sin(angle);
    const z = 83-r*(13.8-0.3*Math.cos(angle))*Math.cos(angle);
    const bottom = 938.7-0.36*(z-84) + 0.6*(1-T.MathUtils.smoothstep(z,69,73)) + 0.5*T.MathUtils.smoothstep(z,87,93)
      - (1-T.MathUtils.smoothstep(Math.abs(x),7,13))*(1-T.MathUtils.smoothstep(z,77,89));
    const top = 944.95-0.39*(z-84)+3.3*Math.exp(-(((x+0.8)/10)**2)-(((z-88)/7.5)**2));
    const y = T.MathUtils.lerp(bottom,top,h);
    const focus = T.MathUtils.smoothstep(Math.cos(angle+0.19),0.906,1);
    const rim = 1-(2*h-1)**2;
    const core = h===1 ? 0.27*Math.sin(Math.PI*r)*(1-r*r) : 0;
    const bulge = focus*(rim + core);
    points.push(x,y,z);
    shift.push(bulge);
    const c = new T.Color(h===1 && r<=0.5 ? 0xffdb8d : 0xf58c32);
    c.multiplyScalar(r>0.5 && h===1 ? 0.83+0.17*Math.cos(12*r*Math.PI) : 1-0.16*rim);
    colors.push(c.r,c.g,c.b);
  }
  vertex(0,0,1);
  const last = 2*rings+levels-1;
  for (let row=1; row<=last; row++) {
    const r = Math.min(1,row/rings,(last+1-row)/rings);
    const h = T.MathUtils.clamp(1-(row-rings)/levels,0,1);
    const start = 1+(row-1)*sides;
    for (let i=0; i<sides; i++) {
      vertex(2*Math.PI*i/sides,r,h);
      const a = start+i, b = start+(i+1)%sides;
      if (row===1) indices.push(0,b,a);
      if (row===last) indices.push(1+last*sides,a,b);
      else indices.push(a,b,b+sides,a,b+sides,a+sides);
    }
  }
  vertex(0,0,0);
  geometry.setIndex(indices);
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const p = new T.Float32BufferAttribute(points,3);
  geometry.setAttribute('position',p);
  return { geometry, deform(change: number) {
    for (let i=0; i<p.count; i++) {
      if (!shift[i]) continue;
      const delta = shift[i]*change;
      p.setXYZ(i,points[3*i]-delta*0.45,points[3*i+1]+delta*3.5,points[3*i+2]-delta*8.6);
    }
  }};
}

export function axialShape(id: string) {
  if (id!=='cuff' && id!=='disc') throw new Error('지원하지 않는 부상 모형');
  const { geometry, deform } = id==='cuff' ? cuffSurface() : discSurface();
  const group = new T.Group();
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: T.DoubleSide });
  group.add(new T.Mesh(geometry,material));
  function update(change: number) {
    deform(change);
    geometry.getAttribute('position').needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  update(0);
  return { group, update, dispose() { geometry.dispose(); material.dispose(); } };
}
