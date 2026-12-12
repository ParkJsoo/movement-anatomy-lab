import { describe, expect, it } from 'vitest';
import { Mesh, Vector3 } from 'three';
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
});
