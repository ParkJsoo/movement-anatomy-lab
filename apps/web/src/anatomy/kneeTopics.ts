import * as T from 'three';
import type { Condition } from './conditions';

export const kneeTopics: Condition[] = [
  {
    id: 'meniscus', title: '반월상연골 손상', area: 'knee', location: '무릎 안쪽 · 넙다리뼈와 정강뼈 사이',
    overlay: '안쪽 반월상연골', hide: ['FJ3365', 'FJ3381'],
    structures: ['FJ3365', 'FJ3387', 'FJ3366', 'FJ3381'], highlight: 'FJ3387',
    target: [-54, 367, 80], direction: [0.52, 0.16, 1], detailDirection: [0.08, 1, 0.18], span: 160, detail: 65,
    contrast: ['초승달 모양의 얇은 안쪽 가장자리가 이어집니다.', '얇은 가장자리가 갈라지고 두꺼운 바깥 테두리는 이어집니다.'],
    mechanism: '반월상연골은 두 뼈 사이에서 하중을 분산합니다. 발을 디딘 채 몸을 급히 틀 때 찢어질 수 있습니다. 나이가 들며 조직이 약해지면 작은 비틀림에도 손상이 생길 수 있습니다.',
    symptom: '무릎이 아프고 붓거나, 굽히고 펼 때 무언가 걸리는 느낌이 들 수 있습니다.',
    steps: [
      '청록색 정강뼈와 그 위 넙다리뼈 사이를 보세요.',
      '넙다리뼈와 무릎뼈를 숨겼습니다. 정강뼈 위 주황색 초승달은 안쪽 반월상연골입니다.',
      '초승달의 오목한 가장자리에서 바깥쪽으로 틈이 벌어집니다. 테두리까지 닿지 않은 부분 방사형 파열의 예입니다.',
    ],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/meniscus-tears/',
    study: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10995731/',
  },
  {
    id: 'acl', title: '전방십자인대 손상', area: 'knee', location: '무릎 중앙 · 정강뼈와 넙다리뼈를 잇는 인대',
    overlay: '전방십자인대', fade: ['FJ3365'], hide: ['FJ3381'],
    structures: ['FJ3365', 'FJ3387', 'FJ3366', 'FJ3381'], highlight: 'FJ3365',
    target: [-75, 381, 78], direction: [0.79, 0.08, 1], detailDirection: [1, 0.33, 0.42], span: 154, detail: 56,
    contrast: ['인대가 정강뼈에서 넙다리뼈까지 비스듬히 이어집니다.', '인대 중간이 끊어져 두 끝 사이에 틈이 보입니다.'],
    mechanism: '전방십자인대는 정강뼈가 넙다리뼈에 비해 앞으로 과도하게 밀리는 것을 막고 무릎이 회전할 때 안정성을 돕습니다. 급한 방향 전환이나 점프 후 불안정한 착지 때 손상될 수 있습니다.',
    symptom: '무릎이 아프고 빠르게 붓거나, 체중을 실을 때 무릎이 갑자기 꺾이는 느낌이 들 수 있습니다.',
    steps: [
      '무릎뼈 뒤쪽, 청록색 넙다리뼈와 아래 정강뼈 사이를 보세요.',
      '무릎뼈를 숨기고 넙다리뼈를 비쳐 보이게 했습니다. 주황색 인대는 정강뼈 앞쪽에서 뒤로 올라갑니다.',
      '뼈에 붙은 양쪽은 그대로 있고 중간이 끊어집니다. 완전 파열 때의 틈을 크게 그린 예입니다.',
    ],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/anterior-cruciate-ligament-acl-injuries/',
    study: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9097243/',
  },
];

// Authored sections from anterior to posterior horn on the right atlas plateau (mm).
// Each row has inner/outer XZ followed by four inferior/superior Y pairs across the wedge.
const meniscus = [
  [-69.0, 98.0, -71.0, 101.0, 370.8, 371.49, 370.956, 373.09, 371.112, 374.9, 371.194, 376.88],
  [-65.41, 96.23, -67.64, 101.55, 371.82, 372.22, 371.45, 373.29, 371.36, 374.87, 371.23, 376.63],
  [-62.0, 95.0, -64.0, 102.0, 373.35, 373.75, 372.46, 374.3, 371.76, 375.27, 371.04, 376.44],
  [-58.89, 94.57, -59.82, 102.21, 372.75, 373.15, 372.51, 374.36, 372.0, 375.51, 371.02, 376.42],
  [-56.0, 94.0, -55.0, 102.0, 371.4, 371.8, 371.86, 373.7, 371.29, 374.8, 370.73, 376.13],
  [-53.26, 92.36, -49.71, 101.1, 369.44, 369.84, 370.24, 372.09, 370.3, 373.82, 369.41, 374.81],
  [-51.0, 90.0, -45.0, 99.0, 367.16, 367.56, 368.34, 370.18, 368.48, 371.99, 366.91, 372.31],
  [-49.5, 87.49, -41.84, 95.4, 365.63, 366.03, 366.57, 368.41, 367.1, 370.61, 365.74, 371.14],
  [-48.6, 85.0, -40.0, 91.0, 364.48, 364.88, 365.37, 367.21, 365.7, 369.21, 365.42, 370.82],
  [-48.11, 82.56, -38.98, 86.56, 363.67, 364.07, 364.19, 366.03, 364.54, 368.05, 364.34, 369.74],
  [-48.2, 80.0, -38.5, 82.0, 363.17, 363.57, 363.01, 364.86, 363.32, 366.83, 363.19, 368.59],
  [-49.01, 77.26, -38.42, 77.1, 362.6, 363.0, 362.4, 364.24, 362.06, 365.57, 361.8, 367.2],
  [-50.2, 74.8, -38.8, 72.0, 362.43, 362.83, 361.79, 363.63, 361.32, 364.83, 360.59, 365.99],
  [-51.47, 73.07, -39.85, 67.03, 362.68, 363.08, 361.53, 363.37, 360.77, 364.28, 359.67, 365.07],
  [-53.2, 72.0, -42.0, 63.0, 363.57, 363.97, 361.78, 363.63, 360.61, 364.12, 358.81, 364.21],
  [-55.72, 71.46, -45.54, 60.54, 364.71, 365.11, 362.75, 364.6, 361.43, 364.95, 359.71, 365.11],
  [-58.5, 71.5, -50.0, 59.0, 366.27, 366.67, 364.03, 365.88, 362.57, 366.08, 361.06, 366.46],
  [-60.98, 72.0, -54.71, 57.81, 369.17, 369.57, 365.38, 367.23, 363.64, 367.15, 362.37, 367.77],
  [-63.2, 72.0, -59.0, 58.0, 370.58, 370.98, 365.07, 366.91, 363.04, 366.56, 362.4, 367.8],
  [-65.28, 70.72, -62.39, 60.35, 369.94, 370.34, 364.42, 366.26, 361.24, 364.76, 360.69, 366.09],
  [-67.0, 69.0, -65.0, 63.0, 368.52, 368.92, 365.24, 367.08, 362.58, 366.09, 360.56, 365.96],
  [-68.17, 67.8, -67.12, 64.05, 367.11, 367.51, 365.17, 367.01, 363.63, 367.14, 362.17, 367.57],
  [-69.0, 67.0, -69.0, 64.0, 365.802, 366.5, 364.599, 366.74, 363.575, 367.38, 362.55, 368.24],
];

// Tibial Y and femoral X at corresponding points around the two ACL footprints.
// The contours fit this atlas. The gap and intermediate shapes are illustrative.
const attachments = [
  [370.564, -82.517],
  [370.504, -81.696],
  [370.38, -80.882],
  [370.137, -80.246],
  [369.939, -80.221],
  [369.528, -80.461],
  [369.303, -80.843],
  [369.054, -81.363],
  [368.808, -81.969],
  [368.588, -82.503],
  [368.493, -82.939],
  [368.406, -83.197],
  [368.54, -83.405],
  [368.726, -83.641],
  [369.034, -83.666],
  [369.592, -83.51],
  [370.201, -83.556],
  [370.581, -83.518],
  [370.581, -83.426],
  [370.604, -83.004],
];

// Atlas heights over three interior rings. A flat triangle fan across these
// ridged footprints either floats above the centre or cuts through the bone.
const footprintRadii = [0.38, 0.66, 0.86];
const footprintHeights = [
  [
    [370.193, 370.156, 370.085, 369.833, 369.637, 369.455, 369.308, 369.174, 369.067, 368.997, 368.971, 368.991, 369.055, 369.158, 369.305, 369.517, 369.725, 369.935, 370.139, 370.208],
    [370.361, 370.296, 370.221, 370.1, 369.76, 369.463, 369.225, 369.061, 368.899, 368.753, 368.64, 368.656, 368.768, 368.947, 369.182, 369.551, 369.912, 370.317, 370.462, 370.477],
    [370.48, 370.396, 370.269, 370.12, 369.938, 369.468, 369.271, 369.057, 368.846, 368.656, 368.508, 368.416, 368.563, 368.796, 369.095, 369.575, 370.128, 370.46, 370.495, 370.514],
  ],
  [
    [-82.68, -82.484, -82.175, -81.944, -81.752, -81.683, -81.817, -82.016, -82.375, -82.695, -82.88, -82.982, -83.05, -83.11, -83.157, -83.185, -83.192, -83.178, -83.042, -82.865],
    [-82.606, -82.128, -81.591, -81.093, -80.933, -80.958, -81.21, -81.561, -81.953, -82.483, -82.85, -82.99, -83.109, -83.214, -83.292, -83.344, -83.357, -83.331, -83.235, -82.928],
    [-82.554, -81.874, -81.174, -80.539, -80.422, -80.712, -81.04, -81.487, -82.008, -82.553, -82.902, -83.124, -83.21, -83.386, -83.407, -83.454, -83.474, -83.441, -83.362, -82.972],
  ],
];

const mix = T.MathUtils.lerp;

function wedgePoint(p: T.Vector3, t: number, j: number, side: number, change: number) {
  const column = Math.min(j, 7 - j);
  const u = column / 3;
  const rest = t * (meniscus.length - 1);
  // The tear opens at the free edge. Keep the outer third and both horns intact.
  const nearTear = Math.max(0, 1 - Math.abs(rest - 11) / 6);
  const row = rest + side * change * 1.25 * Math.max(0, 1 - 1.5 * u) * nearTear ** 2;
  const i = Math.min(Math.floor(row), meniscus.length - 2);
  const sample = (k: number) => mix(meniscus[i][k], meniscus[i + 1][k], row - i);
  p.set(mix(sample(0), sample(2), u), sample(4 + column * 2 + Number(j >= 4)), mix(sample(1), sample(3), u));
}

const fibers = attachments.map(([ty, fx], j) => {
  const angle = 2 * Math.PI * j / attachments.length;
  const u = Math.cos(angle), v = Math.sin(angle);
  const path = new T.CatmullRomCurve3([
    new T.Vector3(-74.2 + 4.7 * u, ty, 91 + 3.4 * v),
    new T.Vector3(-74.8 + 2.9 * u, 375.9 + 1.55 * v, 82 + 1.9 * v),
    new T.Vector3(-76.2 + 2.65 * u, 381.4 + 1.9 * v, 74.6 + 1.5 * v),
    new T.Vector3(-77.95 + 1.85 * u, 386.6 + 3.2 * u + v, 68.1 + 3 * v),
    new T.Vector3(fx, 391 + 4.55 * Math.cos(angle + 0.1), 64.8 + 3.95 * Math.sin(angle + 0.1)),
  ]);
  return { path, uneven: 0.02 * Math.sin(3 * angle) + 0.015 * Math.sin(7 * angle) };
});

function ligamentPoint(p: T.Vector3, t: number, j: number, side: number, change: number) {
  const { path, uneven } = fibers[j];
  const nearTear = 1 - 2 * Math.abs(t - 0.5);
  path.getPoint(t + nearTear * (uneven + side * 0.14 * change), p);
}

export function kneeShape(id: string) {
  if (id !== 'meniscus' && id !== 'acl') throw new Error('지원하지 않는 무릎 설명 모형입니다.');
  const wedge = id === 'meniscus';
  const point = wedge ? wedgePoint : ligamentPoint;
  const columns = wedge ? 8 : fibers.length;
  const rows = 44;
  const group = new T.Group();
  const material = new T.MeshStandardMaterial({ color: 0xf09238, roughness: 0.72, side: T.DoubleSide });
  const halves = [-1, 1].map(side => {
    const geometry = new T.BufferGeometry();
    const vertexCount = (rows + 1) * columns;
    const ringStart = vertexCount + 2;
    const count = wedge ? vertexCount : ringStart + footprintRadii.length * columns;
    const positions = new T.Float32BufferAttribute(new Float32Array(count * 3), 3);
    const indices: number[] = [];
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < columns; j++) {
        const a = i * columns + j, b = i * columns + (j + 1) % columns;
        indices.push(a, a + columns, b, b, a + columns, b + columns);
      }
    }
    function cap(end: number, tear = false) {
      const first = end * rows * columns;
      function triangle(a: number, b: number, c: number) {
        if (end) indices.push(a, c, b);
        else indices.push(a, b, c);
      }
      if (wedge) {
        const width = tear ? 2 : 3;
        for (let j = 0; j < width; j++) {
          const a = first + j, b = first + 7 - j;
          triangle(a, a + 1, b);
          triangle(b, a + 1, b - 1);
        }
      } else if (tear) {
        for (let j = 0; j < columns; j++) triangle(vertexCount + end, first + j, first + (j + 1) % columns);
      } else {
        for (let j = 0; j < columns; j++) {
          const next = (j + 1) % columns;
          triangle(vertexCount + end, ringStart + j, ringStart + next);
          for (let k = 0; k < footprintRadii.length; k++) {
            const inner = ringStart + k * columns;
            const outer = k + 1 === footprintRadii.length ? first : inner + columns;
            triangle(inner + j, outer + j, outer + next);
            triangle(inner + j, outer + next, inner + next);
          }
        }
      }
    }
    cap(side < 0 ? 0 : 1);
    const closedCount = indices.length;
    cap(side < 0 ? 1 : 0, true);
    geometry.setIndex(indices);
    geometry.setAttribute('position', positions);
    group.add(new T.Mesh(geometry, material));
    const p = new T.Vector3();
    const center = new T.Vector3();
    return (change: number) => {
      for (let i = 0; i <= rows; i++) {
        const t = ((side < 0 ? 0 : 1) + i / rows) / 2;
        center.set(0, 0, 0);
        for (let j = 0; j < columns; j++) {
          point(p, t, j, side, change);
          positions.setXYZ(i * columns + j, p.x, p.y, p.z);
          center.add(p);
        }
        if (!wedge && (i === 0 || i === rows)) {
          center.divideScalar(columns);
          if ((side < 0 && i === 0) || (side > 0 && i === rows)) {
            const end = i / rows;
            const axis = side < 0 ? 'y' : 'x';
            center[axis] = side < 0 ? 369.471 : -82.78;
            footprintRadii.forEach((radius, k) => {
              for (let j = 0; j < columns; j++) {
                p.fromBufferAttribute(positions, i * columns + j).lerp(center, 1 - radius);
                p[axis] = footprintHeights[end][k][j];
                positions.setXYZ(ringStart + k * columns + j, p.x, p.y, p.z);
              }
            });
          }
          positions.setXYZ(vertexCount + i / rows, center.x, center.y, center.z);
        }
      }
      geometry.setDrawRange(0, change === 0 ? closedCount : indices.length);
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      return geometry.getAttribute('normal');
    };
  });
  const normal = new T.Vector3(), other = new T.Vector3();
  return {
    group,
    update(change: number) {
      const [a, b] = halves.map(fn => fn(change));
      // Keep the intact surface smooth where the two halves still meet.
      for (let j = 0; j < columns; j++) {
        if (change > 0 && (!wedge || j < 2 || j > 5)) continue;
        const end = rows * columns + j;
        normal.fromBufferAttribute(a, end - columns).add(other.fromBufferAttribute(b, j + columns)).normalize();
        a.setXYZ(end, normal.x, normal.y, normal.z);
        b.setXYZ(j, normal.x, normal.y, normal.z);
      }
    },
    dispose() {
      group.children.forEach(mesh => (mesh as T.Mesh).geometry.dispose());
      material.dispose();
    },
  };
}
