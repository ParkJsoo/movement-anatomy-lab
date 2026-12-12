// @vitest-environment node
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { DoubleSide, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { axialShape, axialTopics } from './axialTopics';

function sample(id: string) {
  const model = axialShape(id);
  const mesh = model.group.children[0] as Mesh;
  const position = mesh.geometry.getAttribute('position');
  function pose(t: number) {
    model.update(t);
    return Array.from({ length: position.count }, (_,i) => new Vector3().fromBufferAttribute(position,i));
  }
  const start = pose(0), end = pose(1);
  for (const t of [0.75,0.25,0.5,0]) {
    const now = pose(t);
    expect(now.every((v,i) => v.distanceTo(start[i].clone().lerp(end[i],t)) < 0.0002)).toBe(true);
    if (t===0) expect(now.every((v,i) => v.equals(start[i]))).toBe(true);
  }
  model.dispose();
  return start.flatMap((p,i) => p.equals(end[i]) ? [] : [{before:p, after:end[i]}]);
}

describe('회전근개와 허리 원반의 부분 손상 예시', () => {
  it('가시위근 힘줄의 겉면 일부만 얇아지고 위팔뼈 쪽 층이 남는다', () => {
    const moved = sample('cuff');
    expect(moved.some(p => p.before.y-p.after.y > 2)).toBe(true);
    expect(moved.every(({ before,after }) =>
      before.x===after.x && before.z===after.z && before.y>after.y && after.x<-170 && after.x>-179
    )).toBe(true);
    const model = axialShape('cuff');
    const p = (model.group.children[0] as Mesh).geometry.getAttribute('position');
    const base = new Map<string,number>();
    for (let i=0; i<p.count; i++) {
      const key = p.getX(i)+','+p.getZ(i);
      base.set(key,Math.min(base.get(key) ?? Infinity,p.getY(i)));
    }
    expect(moved.every(({after}) => after.y-base.get(after.x+','+after.z)! > 0.4)).toBe(true);
    model.dispose();
  });
  it('원반의 뒤쪽 좁은 구역만 척추관 쪽으로 돌출한다', () => {
    const moved = sample('disc');
    expect(moved.some(p => p.before.z-p.after.z > 7)).toBe(true);
    expect(moved.every(({before,after}) =>
      before.z<83 && Math.abs(before.x)<13 && after.z<before.z
    )).toBe(true);
  });
  it('확대 후에도 기준 뼈가 남고 미등록 모형은 거절한다', () => {
    expect(axialTopics.map(topic => topic.highlight)).toEqual(['FJ3368','FJ3168']);
    for (const topic of axialTopics) expect(topic.hide).not.toContain(topic.highlight);
    expect(() => axialShape('unknown')).toThrow();
  });

  it('위팔뼈 부착면과 원반 양면이 원본 뼈의 경사를 따른다', async () => {
    const bytes = readFileSync('public/anatomy/body.glb');
    const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
    scene.scale.setScalar(1000);
    scene.updateMatrixWorld();
    // Regression tolerances for the sampled atlas profiles, not anatomical norms.
    function verify(points: Vector3[], boneId: string, y: number, median: number, max: number) {
      const bone = scene.getObjectByName(boneId) as Mesh;
      (bone.material as MeshStandardMaterial).side = DoubleSide;
      const direction = new Vector3(0,y,0);
      const gaps = points.map(point =>
        new Raycaster(point,direction).intersectObject(bone,false)[0]?.distance ?? Infinity).sort((a,b) => a-b);
      expect(gaps.length).toBeGreaterThan(50);
      expect(gaps[0]).toBeGreaterThan(0);
      expect(gaps[Math.floor(gaps.length/2)]).toBeLessThan(median);
      expect(Math.max(...gaps)).toBeLessThan(max);
    }
    const cuff = axialShape('cuff');
    const insertion = new Map<string,Vector3>();
    const position = (cuff.group.children[0] as Mesh).geometry.getAttribute('position');
    for (let i=0; i<position.count; i++) {
      const p = new Vector3().fromBufferAttribute(position,i);
      const key = p.x+','+p.z;
      if (p.x < -173 && p.y < (insertion.get(key)?.y ?? Infinity)) insertion.set(key,p);
    }
    verify([...insertion.values()].filter((_,i) => i%13===0), 'FJ3368', -1, 0.1, 0.55);
    cuff.dispose();

    const disc = axialShape('disc');
    const p = (disc.group.children[0] as Mesh).geometry.getAttribute('position');
    // Two outer attachment rings must not slide with the moving cutaway.
    const rim = (top: boolean) => Array.from({ length: 128 }, (_,i) => {
      const index = 1 + 23*128 + i;
      return new Vector3().fromBufferAttribute(p,top ? index : p.count-1-index);
    });
    const upper = rim(true), lower = rim(false);
    for (const t of [0,0.5,1]) {
      disc.update(t);
      expect(rim(true)).toEqual(upper);
      expect(rim(false)).toEqual(lower);
      const cap = (top: boolean) => Array.from({ length: 181 }, (_,i) =>
        new Vector3().fromBufferAttribute(p,top ? 17*i : p.count-1-17*i));
      verify([...cap(true), ...upper], 'FJ3165', 1, 0.09, 0.3);
      verify([...cap(false), ...lower], 'FJ3168', -1, 0.09, 0.33);
    }
    disc.dispose();
  });
});
