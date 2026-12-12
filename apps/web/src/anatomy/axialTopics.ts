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

// Coordinates are in the right atlas frame (mm). Each grid follows the
// underlying bone triangles with a narrow clearance to prevent flicker.
// Rows run along the tendon, columns run across the humeral insertion.
const bed = [
  [1333.808, 1334.894, 1335.445, 1336.043, 1336.263, 1336.489, 1336.304, 1336.187, 1336.081],
  [1334.531, 1335.245, 1335.898, 1336.454, 1336.465, 1336.581, 1336.382, 1336.299, 1336.111],
  [1334.853, 1335.564, 1336.025, 1336.469, 1336.528, 1336.532, 1336.417, 1336.248, 1335.993],
  [1335.274, 1335.753, 1336.151, 1336.609, 1336.613, 1336.645, 1336.318, 1336.12, 1335.926],
  [1335.167, 1335.705, 1336.245, 1336.379, 1336.523, 1336.441, 1336.22, 1336.026, 1335.876],
  [1335.146, 1335.721, 1336.22, 1336.407, 1336.318, 1336.287, 1336.074, 1335.941, 1335.577],
  [1335.138, 1335.621, 1335.985, 1336.15, 1336.213, 1336.118, 1336.01, 1335.646, 1335.338],
  [1335.039, 1335.457, 1335.831, 1335.752, 1335.831, 1336.04, 1335.707, 1335.401, 1335.099],
  [1334.687, 1335.084, 1335.45, 1335.448, 1335.528, 1335.713, 1335.456, 1335.156, 1334.86],
  [1334.348, 1334.717, 1335.069, 1335.152, 1335.327, 1335.503, 1335.192, 1334.918, 1334.621],
  [1333.989, 1334.338, 1334.849, 1334.962, 1335.133, 1335.32, 1334.903, 1334.662, 1334.389],
  [1333.834, 1334.343, 1334.803, 1334.89, 1335.018, 1335.013, 1334.628, 1334.385, 1334.177],
  [1333.793, 1334.336, 1334.843, 1334.846, 1334.968, 1334.962, 1334.611, 1334.551, 1333.948],
  [1333.782, 1334.278, 1334.795, 1334.843, 1334.956, 1334.914, 1334.735, 1334.058, 1333.493],
  [1333.716, 1334.201, 1334.685, 1334.957, 1334.863, 1334.856, 1334.295, 1333.782, 1333.068],
  [1333.651, 1334.123, 1334.596, 1334.632, 1334.572, 1334.026, 1333.228, 1332.429, 1330.725],
  [1333.571, 1333.981, 1333.983, 1333.592, 1333.07, 1332.251, 1331.293, 1329.522, 1328.206],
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
    const path = u * (bed.length - 1), width = (1 + v) * (bed[0].length - 1) / 2;
    const row = Math.min(bed.length - 2,Math.floor(path));
    const col = Math.min(bed[0].length - 2,Math.floor(width));
    const sample = (r: number) => T.MathUtils.lerp(bed[r][col],bed[r][col+1],width-col);
    const base = T.MathUtils.lerp(sample(row),sample(row+1),path-row)
      + 0.25 * (1 - T.MathUtils.smoothstep(u,0.22,0.6));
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

// Residuals over the tilted endplate profiles. Each row follows the bone
// at a fixed radius, starting posteriorly. The first sample is the centre.
// The moving wall is bounded separately from the static contact surface.
const l4 = {
  center: 1.446,
  rings: [
    [0.969, 1.325, 1.295, 1.232, 1.194, 1.157, 1.124, 1.108, 1.102, 1.104, 1.127, 1.16, 1.161, 1.163, 1.108, 1.27, 1.394, 1.443, 1.516, 1.37, 1.28, 1.202, 1.184, 1.058, 0.859, 1.041, 1.148, 1.249, 1.256, 1.123, 0.769, 0.83],
    [0.841, 1.021, 0.921, 0.79, 0.701, 0.789, 0.882, 1.027, 1.109, 0.945, 0.812, 0.707, 0.651, 1.034, 1.217, 1.232, 1.047, 1.091, 1.087, 0.94, 0.686, 0.514, 0.415, 0.482, 0.928, 1.0, 0.913, 0.782, 0.803, 0.719, 0.223, 0.687],
    [0.497, 0.644, 0.484, 0.307, 0.257, 0.115, 0.149, 0.299, 0.444, 0.717, 0.526, 0.475, 0.497, 0.438, 0.678, 0.901, 0.654, 0.582, 0.65, 0.349, 0.302, 0.632, 0.674, 0.421, 0.213, 0.148, 0.042, 0.0, 0.126, 0.293, 0.322, 0.428],
    [0.686, 0.622, 0.447, 0.543, 0.559, 0.549, 0.509, 0.415, 0.551, 0.784, 1.019, 0.374, 0.779, 0.488, 0.557, 0.608, 0.893, 0.67, 0.323, 0.074, 0.439, 0.645, 0.628, 0.683, 0.632, 0.51, 0.263, 0.256, 0.5, 0.633, 0.744, 0.704],
    [0.774, 0.57, 0.419, 0.721, 0.753, 0.761, 0.743, 0.695, 0.521, 0.885, 1.078, 1.031, 0.704, 0.699, 0.791, 0.784, 1.051, 0.585, 0.103, 0.442, 0.498, 0.818, 1.094, 1.093, 0.954, 0.733, 0.368, 0.544, 0.755, 0.925, 0.909, 0.611],
    [0.746, 0.503, 0.275, 0.807, 0.886, 0.815, 0.739, 0.527, 0.527, 0.14, 0.045, 0.39, 0.449, 0.645, 0.672, 0.673, 1.089, 0.775, 0.631, 0.502, 0.391, 0.344, 0.367, 0.511, 0.632, 0.445, 0.456, 0.527, 0.531, 0.653, 0.294, 0.544],
  ],
};
const l5 = {
  center: 0.5,
  rings: [
    [0.344, 0.338, 0.342, 0.338, 0.287, 0.381, 0.405, 0.433, 0.463, 0.495, 0.527, 0.557, 0.584, 0.607, 0.626, 0.754, 0.819, 0.84, 0.772, 0.738, 0.684, 0.614, 0.597, 0.574, 0.539, 0.496, 0.432, 0.443, 0.495, 0.495, 0.386, 0.35],
    [0.245, 0.263, 0.25, 0.259, 0.331, 0.278, 0.314, 0.272, 0.305, 0.452, 0.55, 0.599, 0.637, 0.662, 0.679, 1.025, 1.217, 1.077, 0.787, 0.75, 0.735, 0.773, 0.755, 0.718, 0.675, 0.626, 0.592, 0.394, 0.337, 0.351, 0.328, 0.2],
    [0.453, 0.578, 0.593, 0.609, 0.577, 0.61, 0.66, 0.743, 0.706, 0.5, 0.567, 0.616, 0.613, 0.538, 0.46, 0.673, 0.86, 0.628, 0.62, 0.709, 0.742, 0.715, 0.791, 0.891, 0.987, 1.037, 1.002, 0.882, 0.502, 0.338, 0.367, 0.391],
    [0.54, 0.557, 0.575, 0.556, 0.71, 1.168, 1.225, 1.115, 0.974, 0.868, 0.659, 0.566, 0.499, 0.485, 0.494, 0.276, 0.374, 0.471, 0.521, 0.571, 0.637, 0.713, 0.746, 0.905, 1.104, 1.271, 1.475, 1.585, 1.322, 0.726, 0.53, 0.432],
    [0.2, 0.366, 0.402, 1.034, 1.236, 0.275, 0.511, 0.648, 0.684, 0.328, 0.516, 0.57, 0.57, 0.297, 0.225, 0.415, 0.325, 0.259, 0.288, 0.098, 0.536, 0.535, 0.681, 0.626, 0.538, 0.396, 0.259, 0.391, 1.502, 1.355, 0.326, 0.202],
    [0.404, 0.509, 0.294, 1.15, 0.437, 0.0, 0.034, 0.106, 0.036, 0.474, 1.048, 1.488, 1.181, 1.003, 0.622, 0.651, 0.648, 0.574, 0.586, 0.748, 1.074, 1.181, 0.279, 0.31, 0.324, 0.196, 0.26, 0.021, 0.628, 1.383, 0.251, 0.71],
  ],
};

function endplateOffset({center, rings}: typeof l4, radius: number, angle: number) {
  const steps = rings[0].length;
  const radial = radius * rings.length;
  const angular = angle / (2*Math.PI) * steps;
  const row = Math.min(rings.length - 1,Math.floor(radial));
  const i = Math.floor(angular);
  const sample = (ring: number) => ring < 0 ? center
    : T.MathUtils.lerp(rings[ring][i],rings[ring][(i+1)%steps],angular-i);
  return T.MathUtils.lerp(sample(row - 1),sample(row),radial-row);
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
    const y = T.MathUtils.lerp(bottom,top,h)
      + h*h*endplateOffset(l4,r,angle) - (1-h)**2*endplateOffset(l5,r,angle);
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
