import * as T from 'three';
import type { Condition } from './conditions';

export const insertionTopics: Condition[] = [
  {
    id: 'patellar', title: '무릎힘줄병증', area: 'knee', location: '무릎 앞 · 무릎뼈 바로 아래',
    overlay: '무릎힘줄', highlight: 'FJ3381', structures: ['FJ3381', 'FJ3387', 'FJ3365', 'FJ3366'],
    target: [-84, 353, 114], direction: [-0.5, 0.05, 1], detailDirection: [-1, 0, 0.4], span: 153, detail: 58,
    contrast: ['힘줄이 무릎뼈 아래에서 정강뼈까지 이어집니다.', '무릎뼈에 가까운 쪽만 도톰해지고 양 끝은 이어져 있습니다.'],
    mechanism: '무릎힘줄은 허벅지 앞 근육의 힘을 무릎뼈에서 정강뼈로 전달합니다. 점프와 착지를 반복하며 힘줄에 부담이 쌓이면 힘줄 일부가 두꺼워질 수 있습니다.',
    symptom: '무릎뼈 바로 아래가 아프거나 계단을 오르내릴 때 통증이 심해질 수 있습니다.',
    steps: [
      '무릎 앞에 있는 청록색 무릎뼈를 찾으세요.',
      '무릎뼈 아래에서 정강뼈 앞쪽으로 이어지는 주황색 힘줄을 옆에서 보세요.',
      '무릎뼈 바로 아래가 두꺼워지는 예입니다. 두께만으로 통증 유무를 알 수는 없습니다.',
    ],
    source: 'https://my.clevelandclinic.org/health/diseases/patellar-tendonitis-jumpers-knee',
    study: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9528703/',
  },
  {
    id: 'atfl', title: '발목 외측 염좌', area: 'ankle-foot', location: '발목 바깥쪽 · 복사뼈 앞',
    overlay: '앞목말종아리인대', highlight: 'FJ3366', structures: ['FJ3366', 'FJ3385', 'FJ3387', 'FJ3360'],
    target: [-96, -11, 79], direction: [-1, 0.1, 0.58], detailDirection: [-1, 0.05, 0.74], span: 122, detail: 48,
    contrast: ['바깥 복사뼈에서 목말뼈로 인대가 이어집니다.', '완전 파열의 예입니다. 인대가 끊어져 양쪽이 벌어집니다.'],
    mechanism: '발바닥이 안쪽으로 향하게 발목이 접질리면 바깥쪽 인대가 늘어나거나 찢어질 수 있습니다. 그중 바깥 복사뼈 앞쪽의 인대 하나를 살펴봅니다.',
    symptom: '발목 바깥쪽이 아프고 붓거나 멍이 들 수 있습니다.',
    steps: [
      '청록색 종아리뼈 맨 아래에 튀어나온 바깥 복사뼈를 찾으세요.',
      '주황색 앞목말종아리인대가 바깥 복사뼈 앞쪽과 목말뼈를 잇습니다.',
      '인대가 완전히 끊어진 예로 가운데 틈을 크게 그렸습니다. 가벼운 염좌에서는 인대가 이어져 있을 수 있습니다.',
    ],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/sprained-ankle/',
    study: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1570702/',
  },
];

// Right atlas, mm. Each row gives the longitudinal coordinate, centre,
// half width and bone-facing depth (nine samples across each attachment).
const patella = [
  [369, -82, 8, 114.438, 114.786, 115.145, 115.265, 115.157, 115.092, 115.251, 114.814, 113.92],
  [368, -82, 8, 113.986, 114.322, 114.807, 114.848, 114.691, 114.612, 114.61, 114.052, 112.99],
  [367, -82, 8, 113.488, 113.858, 114.364, 114.262, 114.05, 113.893, 113.736, 112.981, 112.06],
  [366, -82.5, 7, 113.081, 113.395, 113.723, 113.586, 113.448, 113.31, 113.201, 112.476, 111.751],
  [364, -82.5, 7, 113.5, 113.7, 113.9, 114, 114, 113.92, 113.76, 113.25, 112.74],
  [362, -82.8, 7.25, 113.75, 113.8, 113.91, 113.95, 113.95, 113.95, 113.82, 113.59, 113.23],
  [360, -83, 7.5, 113.9],
  [359, -83.2, 7.6, 113.95],
  [357, -83.5, 7.8, 114.05],
  [355, -83.8, 7.9, 114.15],
  [353, -84, 8, 114.3],
  [351, -84.3, 8, 114.45],
  [346, -85, 8, 113.3, 114.1, 114.55, 114.8, 114.68, 114.45, 114.22, 113.95, 113.15],
  [343, -85.5, 8, 112.55, 113.88, 114.44, 114.9, 114.65, 114.27, 113.95, 113.67, 112.68],
  [342, -86, 8, 112.196, 113.748, 114.216, 114.767, 114.465, 114.004, 113.627, 113.33, 112.229],
  [341, -86, 8, 112.618, 113.878, 114.325, 114.931, 114.6, 114.122, 113.991, 113.366, 112.03],
  [340, -86, 8, 112.495, 113.854, 114.526, 114.912, 114.756, 114.319, 114.031, 113.19, 111.83],
  [339, -86, 8, 112.371, 113.583, 114.604, 114.774, 114.478, 114.182, 113.914, 112.731, 111.63],
  [338, -86, 8, 112.248, 113.408, 114.429, 114.637, 114.341, 114.045, 113.898, 112.531, 111.431],
  [337, -86, 8, 112.211, 113.281, 114.253, 114.507, 114.204, 113.966, 113.885, 112.479, 111.231],
  [336, -86, 8, 112.036, 113.057, 114.156, 114.435, 114.066, 113.946, 113.865, 112.441, 111.135],
  [335, -86, 8, 111.884, 112.881, 114.085, 114.364, 114.008, 113.926, 113.845, 112.403, 111.098],
];
const ankle = [
  [68, -10, 4, -101.834, -102.237, -102.693, -102.905, -103.14, -103.404, -103.49, -103.592, -103.51],
  [69, -10, 4, -101.087, -101.724, -102.142, -102.377, -102.633, -102.901, -102.975, -103.077, -103.252],
  [70, -10, 4, -100.062, -100.847, -101.558, -101.925, -102.13, -102.399, -102.46, -102.562, -102.663],
  [71, -10, 4, -100.1, -100.77, -101.25, -101.62, -101.9, -102, -102.18, -102.28, -102.37],
  [73, -10.3, 3.9, -100.36, -100.66, -100.93, -101.09, -101.23, -101.34, -101.42, -101.46, -101.5],
  [76, -10.7, 3.8, -99.4],
  [79, -11, 3.7, -97],
  [82, -11.3, 3.7, -94.2],
  [85, -11.6, 3.7, -90.7],
  [87, -11.8, 3.8, -85.52, -86.22, -86.82, -87.03, -87.25, -87.43, -87.4, -87.26, -86.99],
  [88, -12, 3.8, -83.009, -84.03, -84.6, -84.792, -84.984, -85.274, -85.152, -84.918, -84.456],
  [89, -12, 3.8, -83.864, -84.628, -85.079, -85.271, -85.463, -85.655, -85.533, -85.248, -84.785],
  [90, -12, 3.8, -84.584, -85.32, -85.455, -85.749, -86.102, -86.134, -85.914, -85.607, -85.114],
  [91, -12, 3.8, -84.938, -85.542, -85.857, -86.181, -86.48, -86.39, -86.3, -85.986, -85.443],
];

export function insertionShape(id: string) {
  if (id !== 'atfl' && id !== 'patellar') return undefined;
  const knee = id === 'patellar';
  const group = new T.Group();
  const material = new T.MeshStandardMaterial({ color: 0xf09238, roughness: 0.72, side: T.DoubleSide });
  const width = 9;
  const halves = (knee ? [patella] : [ankle.slice(0,7), ankle.slice(6)]).map((rows,half) => {
    const geometry = new T.BufferGeometry();
    const indices: number[] = [];
    const positions = new T.Float32BufferAttribute(new Float32Array(rows.length*width*2*3),3);
    const last = (rows.length-1)*width*2;
    const stride = width*2;
    const quad = (a:number,b:number,c:number,d:number) => indices.push(a,b,c,a,c,d);
    for (let i=0;i<last;i+=stride) {
      for (let j=0;j<width-1;j++) {
        const p = i+j, q = p+width;
        quad(p,p+1,p+stride+1,p+stride);
        quad(q,q+stride,q+stride+1,q+1);
      }
      const e = i+width-1;
      quad(i,i+stride,i+stride+width,i+width);
      quad(e,e+width,e+stride+width,e+stride);
    }
    function cap(bottom:boolean) {
      for (let j=0;j<width-1;j++) {
        const p = bottom ? last+j : j;
        if (bottom) quad(p,p+1,p+width+1,p+width);
        else quad(p,p+width,p+width+1,p+1);
      }
    }
    cap(half===1);
    const open = indices.length;
    cap(half===0);
    geometry.setIndex(indices);
    geometry.setAttribute('position',positions);
    group.add(new T.Mesh(geometry,material));
    return (change:number) => {
      rows.forEach(([s,centre,radius,...depth],i) => {
        const taper = knee ? Math.min((369-s)/5,(s-335)/6) : Math.min((s-68)/4,(91-s)/4);
        for (let j=0;j<width;j++) {
          const u = j/4-1;
          const across = centre+radius*u;
          const base = depth[j] ?? depth[0];
          const thickness = 0.55+(knee ? 3.8 : 1.65)*T.MathUtils.smoothstep(taper,0,1)*(1-0.48*u*u);
          const a = i*stride+j;
          if (knee) {
            const growth = change*4.3*Math.exp(-(((s-359)/5)**2))*(1-0.55*u*u)
              *T.MathUtils.smoothstep(s,347,352)*(1-T.MathUtils.smoothstep(s,362,366));
            positions.setXYZ(a,across,s,base);
            positions.setXYZ(a+width,across,s,base+thickness+growth);
          } else {
            const pull = (half ? 1 : -1)*change*(2.4+0.25*Math.sin(3*j))
              *(1-T.MathUtils.smoothstep(Math.abs(s-79),0,7));
            positions.setXYZ(a,base+pull*0.8,across,s+pull);
            positions.setXYZ(a+width,base+pull*0.8-thickness,across,s+pull);
          }
        }
      });
      geometry.setDrawRange(0,knee || change>0 ? indices.length : open);
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      return geometry.getAttribute('normal');
    };
  });
  const normal = new T.Vector3(), other = new T.Vector3();
  return {
    group,
    landmark: knee ? undefined : { piece: 0, index: 6*width*2 + width + 4 },
    update(change:number) {
      const [a,b] = halves.map(fn => fn(change));
      if (!knee && !change) for (let j=0;j<width*2;j++) {
        const end = a.count-width*2+j;
        normal.fromBufferAttribute(a,end).add(other.fromBufferAttribute(b,j)).normalize();
        a.setXYZ(end,normal.x,normal.y,normal.z);
        b.setXYZ(j,normal.x,normal.y,normal.z);
      }
    },
    dispose() {
      group.children.forEach(m => (m as T.Mesh).geometry.dispose());
      material.dispose();
    },
  };
}
