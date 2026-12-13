import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createDeviation } from './wristDeviation';
import type { MotionClip } from './motion';

const counts: Record<string, number> = { FJ1489: 1564, FJ1472: 1601, FJ1473: 1598 };
const fixed = ['FJ3368', 'FJ3349', 'FJ3391'];
const soft = ['FJ1496', 'FJ1489', 'FJ1490', 'FJ1472', 'FJ1473', 'FJ1518'];
const carpal = ['FJ3383', 'FJ3374', 'FJ3390', 'FJ3382'];
const distal = ['FJ3352', 'FJ3354', 'FJ3358', 'FJ3325', ...Array.from({ length: 19 }, (_, i) => 'other-' + i)];
const ids = [...fixed, ...soft, ...carpal, ...distal];
const origin = new Vector3(-215, 1040, 90), tip = new Vector3(-266, 777, 122);
const junction = new Vector3(-225, 834, 114);
const handle = new Vector3(-270, 704, 151);

// Co-located test markers isolate relative movement. The artificial
// triangle at the wrist represents the shared attachment and a guide point.
function fixture(): MotionClip {
  return {
    identity: {
      clip: 'wrist-flexion-ee9a0c08ac319adea72645ecd44baa10d9ee792ae26e5ddaa0014c319b3be587',
      asset: 'bp3d4-wrist-five-e4dd05e38bdacfcf', explanation: 'wrist-motion-five-d83713669cfa199f',
    },
    frameCount: 121, fps: 24, bounds: [[-320, 650, 0], [0, 1300, 210]],
    structures: ids.map(id => ({
      id, name: id, count: counts[id] ?? 3, layer: soft.includes(id) ? 'superficial' : 'bones',
      indices: [0, 1, 2], bounds: [[-320, 650, 0], [0, 1300, 210]],
    })),
    writeWorldPositions(id, frame, out) {
      if (frame !== 0) throw Error('기울이기에 굽힘 동작 사용');
      for (let i = 0; i < out.length; i += 3) (id === 'FJ3325' ? handle : tip).toArray(out, i);
      if (id === 'FJ3325') return;
      origin.toArray(out, 3);
      if (id === 'FJ1518') junction.toArray(out);
      new Vector3(-265, 850, 113).toArray(out, 6);
      if (id === 'FJ1473') junction.toArray(out, 6);
      if (id === 'FJ1489') new Vector3(-269, 799, 111).toArray(out, 3 * 103);
    },
  };
}
function setup() {
  const pose = createDeviation(fixture());
  const point = (id: string, angle: number, i = 0) => {
    const out = new Float32Array((counts[id] ?? 3) * 3);
    pose.write(id, angle, out);
    return new Vector3().fromArray(out, i * 3);
  };
  return { pose, point };
}

describe('오른쪽 손목 좌우 기울이기', () => {
  it('기준 자세와 보정 삼각형의 판본을 제한한다', () => {
    const c = fixture();
    expect(() => createDeviation({ ...c, identity: { ...c.identity, clip: 'other' } })).toThrow();
    expect(() => createDeviation({ ...c, structures: c.structures.slice(1) })).toThrow();
    c.structures.find(s => s.id === 'FJ1472')!.count--;
    expect(() => createDeviation(c)).toThrow();
  });

  it('중립에서 양쪽으로 움직여도 고정부와 부착부가 이탈하지 않는다', () => {
    const { point, pose } = setup();
    for (const a of [-18, -6.75, -.001, 0, .001, 7.3, 12, -6.75, 0]) {
      for (const id of fixed) expect(point(id, a)).toEqual(tip);
      for (const id of soft) expect(point(id, a, 1)).toEqual(origin);
      for (const [id, bone] of [
        ['FJ1496', 'FJ3352'], ['FJ1489', 'FJ3354'], ['FJ1490', 'FJ3352'],
        ['FJ1472', 'FJ3358'], ['FJ1473', 'FJ3382'],
      ]) expect(point(id, a)).toEqual(point(bone, a));
      expect(point('FJ1518', a)).toEqual(point('FJ1473', a, 2));
      expect(point('FJ3325', a).distanceTo(pose.handleAt(a))).toBeLessThan(.0001);
      expect(point('FJ3352', a).distanceTo(point('FJ3325', a))).toBeCloseTo(tip.distanceTo(handle), 3);
    }
  });

  it('손배뼈와 반달뼈는 별도로 회전하고 힘줄의 국소 이동과 이음새가 유지된다', () => {
    const { point, pose } = setup();
    for (const a of [-18, 12]) {
      expect(Math.sign(pose.handleAt(a).x - handle.x)).toEqual(-Math.sign(a));
      const axis = (id: string) => point(id, a, 1).sub(point(id, a)).normalize();
      const distal = axis('FJ3352');
      expect(axis('FJ3383').angleTo(distal)).toBeGreaterThan(.05);
      expect(axis('FJ3374').angleTo(axis('FJ3383'))).toBeGreaterThan(.01);
      expect(point('FJ1490', a, 2).distanceTo(point('FJ1490', 0, 2))).toBeGreaterThan(1);
      expect(point('FJ1489', a, 114)).not.toEqual(point('FJ1489', a));
      expect(point('FJ1489', a, 1155)).toEqual(point('FJ1489', a, 107));
    }
  });

  it('검수 범위를 넘지 않고 어느 방향에서 돌아와도 같은 자세를 재현한다', () => {
    const { point, pose } = setup();
    expect([pose.min, pose.max]).toEqual([-18, 12]);
    const sample = point('FJ1490', -3.6, 2);
    expect(pose.handleAt(55)).toEqual(pose.handleAt(12));
    expect(point('FJ1472', -45)).toEqual(point('FJ1472', -18));
    expect(pose.handleAt(0)).toEqual(handle);
    expect(point('FJ1490', -3.6, 2)).toEqual(sample);
    expect(() => pose.handleAt(NaN)).toThrow();
    expect(() => point('FJ3352', Infinity)).toThrow();
    expect(() => point('unknown', 0)).toThrow();
    expect(() => pose.write('FJ3352', 0, new Float32Array(3))).toThrow();
  });
});
