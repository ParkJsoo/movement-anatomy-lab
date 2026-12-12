// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Box3, BufferGeometry, Mesh, Ray, Raycaster, Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitSoleus, footShape, footTopics } from './footTopics';

async function loadAtlas() {
  const bytes = readFileSync('public/anatomy/body.glb');
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
  return scene;
}

const atlas = loadAtlas();
async function atlasMesh(id: string) {
  return (await atlas).getObjectByName(id) as Mesh;
}

// Keep segments finite and check both directions. A gap between vertices alone
// does not rule out one surface cutting through a face of its neighbour.
function surface(geometry: BufferGeometry, scale: number) {
  const position = geometry.getAttribute('position');
  const index = geometry.index!;
  const vertex = (i: number) => new Vector3().fromBufferAttribute(position, index.getX(i)).multiplyScalar(scale);
  return Array.from({ length: index.count / 3 }, (_, face) => {
    const i = face * 3;
    const triangle = new Triangle(vertex(i), vertex(i + 1), vertex(i + 2));
    return { triangle, bounds: new Box3().setFromPoints([triangle.a, triangle.b, triangle.c]) };
  });
}

function intersects(first: ReturnType<typeof surface>, second: ReturnType<typeof surface>) {
  const ray = new Ray(), point = new Vector3();
  function crosses(edge: Triangle, { a, b, c }: Triangle) {
    function hit(start: Vector3, end: Vector3) {
      ray.origin.copy(start);
      ray.direction.subVectors(end, start).normalize();
      return ray.intersectTriangle(a, b, c, false, point) && start.distanceToSquared(point) <= start.distanceToSquared(end);
    }
    return hit(edge.a, edge.b) || hit(edge.b, edge.c) || hit(edge.c, edge.a);
  }
  const sorted = [...second].sort((x, y) => x.bounds.min.y - y.bounds.min.y);
  const sharesVertex = (x: Triangle, y: Triangle) =>
    [x.a, x.b, x.c].some(p => p.equals(y.a) || p.equals(y.b) || p.equals(y.c));
  for (const x of first) {
    for (const y of sorted) {
      if (y.bounds.min.y > x.bounds.max.y) break;
      if (!x.bounds.intersectsBox(y.bounds)) continue;
      if (first === second && sharesVertex(x.triangle, y.triangle)) continue;
      if (crosses(x.triangle, y.triangle) || crosses(y.triangle, x.triangle)) return true;
    }
  }
  return false;
}

function positions(model: ReturnType<typeof footShape>, t: number) {
  model.update(t);
  const geometry = (model.group.children[0] as Mesh).geometry;
  return geometry.getAttribute('position').array.slice();
}

describe('발목 뒤와 발바닥의 두께 변화', () => {
  it('원본을 유지하고 힘줄 중간부만 두껍게 한다', async () => {
    const original = (await atlasMesh('FJ1405')).geometry;
    const raw = original.getAttribute('position').array.slice();
    const model = footShape('achilles', original);
    const base = positions(model, 0);
    const changed = positions(model, 1);
    for (let i = 0; i < raw.length; i += 3) {
      const y = raw[i + 1] * 1000;
      if (y >= -8 && y <= 26) {
        for (let j = i; j < i + 3; j++) expect(base[j]).toBe(Math.fround(raw[j] * 1000));
      }
    }
    let bulge = 0;
    for (let i = 0; i < base.length; i += 3) {
      if (base[i + 1] !== changed[i + 1]) throw Error('힘줄 길이 방향 이동');
      if (base[i + 1] < -24 || base[i + 1] > 26) {
        if (base[i] !== changed[i] || base[i + 2] !== changed[i + 2]) throw Error('끝부분 이동');
      }
      bulge = Math.max(bulge, base[i + 2] - changed[i + 2]);
    }
    expect(bulge).toBeGreaterThan(4);
    expect(raw.every((v, i) => original.getAttribute('position').array[i] === v)).toBe(true);
    model.dispose();
  });
  it('발꿈치뼈와 세 근육의 연결점이 힘줄 표면에 가깝고 서로 뚫지 않는다', async () => {
    const original = (await atlasMesh('FJ1405')).geometry;
    const raw = surface(original, 1000);
    const model = footShape('achilles', original);
    const tendon = surface((model.group.children[0] as Mesh).geometry, 1);
    expect(intersects(raw, raw)).toBe(true);
    expect(intersects(tendon, tendon)).toBe(false);
    const contacts = {
      FJ3360: [195, 269, 315, 316, 378],
      FJ1437: [116, 165, 167, 215, 259],
      FJ1394: [4, 8, 11, 13, 28, 64],
      FJ1397: [11, 61, 171],
    };
    for (const [id, markers] of Object.entries(contacts)) {
      const source = (await atlasMesh(id)).geometry;
      const before = source.getAttribute('position').array.slice();
      const neighbour = id === 'FJ1437' ? fitSoleus(source) : source;
      expect(intersects(raw, surface(source, 1000)), id).toBe(true);
      expect(intersects(tendon, surface(neighbour, 1000)), id).toBe(false);
      for (const i of markers) {
        const p = new Vector3().fromBufferAttribute(neighbour.getAttribute('position'), i).multiplyScalar(1000);
        const closest = new Vector3();
        const gap = Math.min(...tendon.map(({ triangle }) => triangle.closestPointToPoint(p, closest).distanceTo(p)));
        expect(gap, id).toBeLessThan(0.1);
      }
      expect(source.getAttribute('position').array).toEqual(before);
      if (neighbour !== source) neighbour.dispose();
    }
    model.dispose();
  });
  it('족저근막은 발꿈치 부근 아래로만 두꺼워지고 앞발과 뼈 쪽 표면은 움직이지 않는다', async () => {
    const heel = await atlasMesh('FJ3360');
    const ray = new Raycaster();
    let contacts = 0;
    const model = footShape('plantar');
    const base = positions(model, 0);
    const changed = positions(model, 1);
    expect(intersects(surface((model.group.children[0] as Mesh).geometry, 1), surface(heel.geometry, 1000))).toBe(false);
    let bulge = 0;
    for (let i = 0; i < base.length; i += 3) {
      const down = base[i + 1] - changed[i + 1];
      if (base[i] !== changed[i] || base[i + 2] !== changed[i + 2] || down < 0 || (down > 0 && base[i + 2] > 90)) {
        throw Error('족저근막 두께 변화 범위');
      }
      // Check each proximal landmark against the real atlas in metres.
      if (base[i + 2] === 48 && base[i + 1] > -69) {
        expect(down).toBe(0);
        ray.set(new Vector3().fromArray(base, i).multiplyScalar(0.001), new Vector3(0, 1, 0));
        const hit = ray.intersectObject(heel)[0];
        expect(hit.distance * 1000).toBeLessThan(0.04);
        contacts++;
      }
      bulge = Math.max(bulge, down);
    }
    expect(contacts).toBe(11);
    expect(bulge).toBeGreaterThan(4);
    model.dispose();
  });
  it.each(footTopics)('$title 중간 단계와 처음으로 되감기를 재현한다', async ({id}) => {
    const model = footShape(id, id === 'achilles' ? (await atlasMesh('FJ1405')).geometry : undefined);
    const base = positions(model, 0);
    const middle = positions(model, 0.5);
    const end = positions(model, 1);
    expect(middle.every((v, i) => Math.abs(v - (base[i] + end[i]) / 2) < 0.00002)).toBe(true);
    const back = positions(model, 0);
    expect(back.every((v, i) => v === base[i])).toBe(true);
    model.dispose();
  });
  it('원본이 없는 아킬레스건과 알 수 없는 주제를 다른 조직으로 대체하지 않는다', () => {
    expect(() => footShape('achilles')).toThrow();
    expect(() => footShape('achilles', new BufferGeometry())).toThrow();
    expect(() => fitSoleus(new BufferGeometry())).toThrow();
    expect(() => footShape('unknown')).toThrow();
  });
});
