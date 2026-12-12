// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BufferGeometry, Mesh, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { footShape, footTopics } from './footTopics';

async function atlasMesh(id: string) {
  const bytes = readFileSync('public/anatomy/body.glb');
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
  return scene.getObjectByName(id) as Mesh;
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
    expect(raw.every((v, i) => Math.fround(v * 1000) === base[i])).toBe(true);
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
  it('족저근막은 발꿈치 부근 아래로만 두꺼워지고 앞발과 뼈 쪽 표면은 움직이지 않는다', async () => {
    const heel = await atlasMesh('FJ3360');
    const ray = new Raycaster();
    let contacts = 0;
    const model = footShape('plantar');
    const base = positions(model, 0);
    const changed = positions(model, 1);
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
        expect(hit.distance * 1000).toBeLessThan(0.12);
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
    expect(() => footShape('unknown')).toThrow();
  });
});
