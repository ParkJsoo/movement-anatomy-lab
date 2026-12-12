// @vitest-environment node
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { DoubleSide, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { kneeShape, kneeTopics } from './kneeTopics';

describe('오른쪽 무릎의 두 파열 예시', () => {
  it('설명에 맞는 뼈를 확대 시 숨기거나 비쳐 보이게 한다', () => {
    const [meniscus, acl] = kneeTopics;
    expect(meniscus.hide).toEqual(['FJ3365', 'FJ3381']);
    expect(acl.hide).toEqual(['FJ3381']);
    expect(acl.fade).toContain(acl.highlight);
    expect(() => kneeShape('unknown')).toThrow();
  });

  it.each(['meniscus', 'acl'])('%s 모형의 부착부는 고정하고 파열 범위만 벌린 뒤 복원한다', id => {
    const model = kneeShape(id);
    const [a, b] = model.group.children as Mesh[];
    const wedge = id === 'meniscus';
    const columns = wedge ? 8 : 20;
    // The ligament has two cap centres and three interior footprint rings.
    const lastRow = a.geometry.getAttribute('position').count - columns - (wedge ? 0 : 2 + 3*columns);
    const vertex = (mesh: Mesh, i: number, attr = 'position') =>
      new Vector3().fromBufferAttribute(mesh.geometry.getAttribute(attr), i);
    const roots = () => Array.from({ length: columns }, (_, j) =>
      [vertex(a, j), vertex(b, lastRow + j)]);
    const gap = (j: number) => vertex(a, lastRow + j).distanceTo(vertex(b, j));
    model.update(0);
    const before = roots();
    for (let j = 0; j < columns; j++) {
      expect(gap(j)).toBe(0);
      expect(vertex(a, lastRow + j, 'normal')).toEqual(vertex(b, j, 'normal'));
    }
    let previous = 0;
    for (const change of [0.1, 0.5, 0.9, 1]) {
      model.update(change);
      expect(roots()).toEqual(before);
      expect(gap(0)).toBeGreaterThan(previous);
      previous = gap(0);
      if (wedge) {
        expect(gap(1)).toBeLessThan(gap(0));
        for (const j of [2, 3, 4, 5]) expect(gap(j)).toBe(0);
      } else {
        for (let j = 0; j < columns; j++) expect(gap(j)).toBeGreaterThan(0);
      }
    }
    model.update(0);
    for (let j = 0; j < columns; j++) expect(gap(j)).toBe(0);
    model.dispose();
  });

  it('양쪽 인대 부착면과 연골 앞뒤 뿔이 원본 뼈에 가깝고 변형 중 고정된다', async () => {
    const bytes = readFileSync('public/anatomy/body.glb');
    const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
    scene.scale.setScalar(1000);
    scene.updateMatrixWorld();
    for (const id of ['acl', 'meniscus']) {
      const model = kneeShape(id);
      const ligament = id === 'acl';
      const columns = ligament ? 20 : 8;
      for (const [end, mesh] of (model.group.children as Mesh[]).entries()) {
        const femur = ligament && end === 1;
        const bone = scene.getObjectByName(femur ? 'FJ3365' : 'FJ3387') as Mesh;
        (bone.material as MeshStandardMaterial).side = DoubleSide;
        const direction = femur ? new Vector3(-1,0,0) : new Vector3(0,-1,0);
        const position = mesh.geometry.getAttribute('position');
        const perimeter = Array.from({ length: ligament ? columns : 4 }, (_, j) => end*44*columns+j);
        const interior = ligament ? [45*columns+end,
          ...Array.from({ length: 3*columns }, (_, j) => 45*columns+2+j)] : [];
        const sample = () => [...perimeter, ...interior].map(i => new Vector3().fromBufferAttribute(position,i));
        model.update(0);
        const rest = sample();
        const gaps = rest.map(point =>
          new Raycaster(point,direction).intersectObject(bone,false)[0]?.distance ?? Infinity);
        // Geometric regression bounds for this atlas, in model mm.
        expect(Math.min(...gaps)).toBeGreaterThan(0);
        expect(Math.max(...gaps.slice(0,perimeter.length))).toBeLessThan(ligament ? (femur ? 0.072 : 0.105) : 0.05);
        expect(Math.max(...gaps)).toBeLessThan(0.15);
        for (const t of [0.25, 0.5, 0.75, 1]) {
          model.update(t);
          expect(sample()).toEqual(rest);
        }
      }
      model.dispose();
    }
  });
});
