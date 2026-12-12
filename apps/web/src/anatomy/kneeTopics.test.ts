import { describe, expect, it } from 'vitest';
import { Mesh, Vector3 } from 'three';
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
    // The ligament also has one cap centre at each end.
    const lastRow = a.geometry.getAttribute('position').count - columns - (wedge ? 0 : 2);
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
});
