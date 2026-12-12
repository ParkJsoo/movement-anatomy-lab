import * as T from 'three';
import { detachedFaces, fitTendon } from './achillesFit';
export { attachCalf } from './achillesFit';
import type { Condition } from './conditions';

const hindfoot = ['FJ3360', 'FJ3385', 'FJ3387', 'FJ3366'];
const forefoot = [
  'FJ3308', 'FJ3377', 'FJ3370', 'FJ3373', 'FJ3364',
  'FJ3351', 'FJ3353', 'FJ3355', 'FJ3357', 'FJ3359',
  'FJ3310', 'FJ3319', 'FJ3320', 'FJ3321', 'FJ3324',
  'FJ3300', 'FJ3301', 'FJ3302', 'FJ3305', 'FJ3192', 'FJ3189', 'FJ3190', 'FJ3191', 'FJ3195',
];

export const footTopics: Condition[] = [
  {
    id: 'achilles', title: '아킬레스건병증', area: 'ankle-foot',
    location: '발목 뒤 · 아킬레스건 중간부', overlay: '아킬레스건',
    structures: [...hindfoot, ...forefoot, 'FJ1405', 'FJ1437', 'FJ1394', 'FJ1397'],
    highlight: 'FJ3360', target: [-58, -11, 36], direction: [1, 0, -0.18],
    span: 245, detail: 119,
    mechanism: '아킬레스건은 종아리 근육의 힘을 발꿈치뼈로 전달합니다. 반복적인 부하와 관련해 힘줄 중간부가 두꺼워질 수 있습니다.',
    symptom: '아침에 발목 뒤가 뻣뻣하거나 활동할수록 힘줄을 따라 통증이 심해질 수 있습니다.',
    steps: [
      '발꿈치뼈(종골) 뒤쪽에서 종아리로 이어지는 주황색 힘줄을 찾으세요.',
      '뼈에 붙는 끝에서 위로 올라가며 힘줄의 앞뒤 두께를 보세요.',
      '중간부가 볼록하게 두꺼워진 예입니다. 차이를 확대해 그렸고 힘줄은 끊어지지 않았습니다.',
    ],
    contrast: ['힘줄 중간부의 두께가 비교적 고릅니다.', '뼈에 붙는 끝보다 위쪽이 볼록해집니다.'],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/achilles-tendinitis/',
    study: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3076576/',
  },
  {
    id: 'plantar', title: '족저근막염', area: 'ankle-foot',
    location: '발바닥 · 발꿈치 안쪽', overlay: '족저근막 중심띠',
    structures: [...hindfoot, ...forefoot], highlight: 'FJ3360',
    target: [-68, -66, 64], direction: [0.84, -0.9, 0.34], detailDirection: [1, -0.14, 0.39],
    span: 328, detail: 84,
    mechanism: '족저근막은 발꿈치뼈에서 앞발로 이어져 발의 아치를 받칩니다. 반복적인 부하 등 여러 요인이 관여하며 발꿈치 쪽 근막이 두꺼워질 수 있습니다.',
    symptom: '아침에 일어나거나 오래 쉬었다가 첫걸음을 뗄 때 발꿈치 바닥이 아플 수 있습니다.',
    steps: [
      '발꿈치뼈 아래에서 앞발로 펼쳐지는 주황색 띠를 보세요. 앞발 쪽은 발허리뼈 머리 부근까지만 그렸습니다.',
      '발꿈치뼈 안쪽 아래에 붙는 근막의 두께를 옆에서 보세요.',
      '발꿈치 가까운 부분이 두꺼워진 예를 확대했습니다. 두께만으로 염증 여부를 알 수는 없습니다.',
    ],
    contrast: ['발꿈치 아래로 얇은 띠가 이어집니다.', '발꿈치 가까운 띠가 두꺼워집니다.'],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/plantar-fasciitis-and-bone-spurs/',
    study: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5265197/',
  },
];

// Fit the calf and heel once, then hold both interfaces fixed. Bisect edges through
// the shaft so the bulge follows the local section instead of a few long facets.
function tendon(original: T.BufferGeometry) {
  const source = original.getAttribute('position');
  const index = original.index;
  if (!source || index?.count !== 11646) throw new Error('아킬레스건의 원본 표면이 필요합니다.');
  const points = Array.from({ length: source.count }, (_, i) =>
    new T.Vector3().fromBufferAttribute(source, i).multiplyScalar(1000));
  fitTendon(points);
  const edges = new Map<string, number>();
  const faces: number[] = [];
  // Only bisect edges within the animation interval. Neighbouring triangles
  // must make the same decision about their shared edge, including at both ends.
  function span(a: number, b: number) {
    const top = Math.max(a, b), bottom = Math.min(a, b);
    return bottom >= 26 || top <= -24 ? 0 : top - bottom;
  }
  function split(a: number, b: number, c: number) {
    // Split the edge spanning the greatest height first, so the recursion
    // reduces the height range even on very narrow triangles.
    const ya = points[a].y, yb = points[b].y, yc = points[c].y;
    const longest = Math.max(span(ya, yb), span(yb, yc), span(yc, ya));
    if (longest <= 4) {
      faces.push(a, b, c);
      return;
    }
    if (span(yb, yc) === longest) [a, b, c] = [b, c, a];
    else if (span(yc, ya) === longest) [a, b, c] = [c, a, b];
    const key = a < b ? a + '/' + b : b + '/' + a;
    let m = edges.get(key);
    if (m === undefined) {
      m = points.push(points[a].clone().lerp(points[b], 0.5)) - 1;
      edges.set(key, m);
    }
    split(a, m, c);
    split(m, b, c);
  }
  for (let i = 0; i < index.count; i += 3) {
    if (!detachedFaces.has(i / 3)) split(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  const delta = points.map(({ x, y, z }) => {
    const w = Math.max(0, 1 - ((y - 1) / 25) ** 2) ** 2;
    return new T.Vector3((x + 58) * 0.2 * w, 0, (z - (37.7 + 0.16 * y) - 2) * w);
  });
  return { points, delta, faces };
}

// Right central band, simplified up to the metatarsal heads. The first row
// follows the plantar surface of the medial tubercle at z=48 mm. The bands
// diverge toward each MTP joint; the plantar plates and distal slips are omitted.
const heelY = [-67.745, -67.993, -68.241, -68.39, -68.438, -68.448, -68.41, -68.358, -68.306, -68.273, -67.856];
// The ninth interval straddles a ridge of the heel. Follow the ridge at x=-64.627.
const borders = [[-88, 186], [-106.5, 180.5], [-121.5, 174.5], [-131, 166.5], [-138.5, 154], [-145.5, 139]];
const heads = [[-97, 183], [-116, 178], [-127, 171], [-135, 162], [-142, 146]];

function fascia() {
  const points: T.Vector3[] = [];
  const delta: T.Vector3[] = [];
  const faces: number[] = [];
  const rows = 64, fork = 36;
  const { lerp, smoothstep } = T.MathUtils;
  function quad(a: number, b: number, c: number, d: number) {
    faces.push(a, b, c, c, b, d);
  }
  let previous: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const branch = smoothstep(i, fork, rows);
    const arch = Math.sin(Math.PI * smoothstep(t, 0.06, 0.96)) ** 2;
    const row: number[] = [];
    for (let digit = 0; digit < 5; digit++) {
      for (let j = 0; j <= 2; j++) {
        const k = digit * 2 + j;
        if (i <= fork && j === 0 && digit > 0) {
          row.push(row[row.length - 1]); // continuous sheet before the fork
          continue;
        }
        const axis = (n: number) => lerp(borders[digit][n], borders[digit + 1][n], j / 2);
        const inset = (1 - j) * [6.8, 4.6, 4, 3.8, 3.4][digit];
        const x = lerp(k === 9 ? -64.627 : -56 - k, lerp(axis(0), heads[digit][0] + inset, branch), t);
        const z = lerp(48, lerp(axis(1), heads[digit][1] + 0.5 * inset, branch), t);
        const y = i === 0 ? heelY[k] : -68.78 + 5 * arch - 2 * smoothstep(t, 0.6, 1);
        const thickening = 5 * Math.max(0, 1 - ((z - 59) / 28) ** 2) ** 2;
        const thickness = 3 - 1.5 * t;
        const bevel = Math.abs(1 - j) * branch * 0.35;
        row.push(points.length);
        points.push(new T.Vector3(x, y - bevel, z), new T.Vector3(x, y - thickness + bevel, z));
        delta.push(new T.Vector3(), new T.Vector3(0, -thickening, 0));
      }
      const first = digit * 3;
      for (const k of [first, first + 1]) {
        const a = previous[k], b = previous[k + 1], c = row[k], d = row[k + 1];
        if (i > 0) {
          quad(a, b, c, d);
          quad(a + 1, c + 1, b + 1, d + 1);
        }
        if (i === 0) quad(c, c + 1, d, d + 1);
        if (i === rows) quad(c, d, c + 1, d + 1);
      }
      if (i > 0) {
        const a = previous[first], b = previous[first + 2], c = row[first], d = row[first + 2];
        if (digit === 0 || i > fork) quad(a, c, a + 1, c + 1);
        if (digit === 4 || i > fork) quad(b, b + 1, d, d + 1);
      }
    }
    previous = row;
  }
  return { points, delta, faces };
}

export function footShape(id: string, original?: T.BufferGeometry) {
  if (id !== 'plantar' && !(id === 'achilles' && original)) throw new Error('발 부위 설명 모형을 만들 수 없습니다.');
  const { points, delta, faces } = id === 'plantar' ? fascia() : tendon(original!);
  const group = new T.Group();
  const geometry = new T.BufferGeometry().setFromPoints(points).setIndex(faces);
  const material = new T.MeshStandardMaterial({ color: 0xf09238, emissive: 0x643006, emissiveIntensity: 0.46, roughness: 0.72, side: T.DoubleSide });
  group.add(new T.Mesh(geometry, material));
  const position = geometry.getAttribute('position');
  let last: number | undefined;
  function update(change: number) {
    if (last === change) return;
    last = change;
    points.forEach((p, i) => {
      const d = delta[i];
      position.setXYZ(i, p.x + d.x * change, p.y + d.y * change, p.z + d.z * change);
    });
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  update(0);
  return { group, update, dispose() { geometry.dispose(); material.dispose(); } };
}
