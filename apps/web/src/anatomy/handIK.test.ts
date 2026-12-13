import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createHandIK } from './handIK';

const pivot = new Vector3(-210, 1042, 71);
function target(direction: number, radius: number) {
  const angle = direction * Math.PI / 180;
  return new Vector3(pivot.x, pivot.y - radius * Math.cos(angle), pivot.z + radius * Math.sin(angle));
}

function fixture(start = 17) {
  return {
    pivot,
    tipAt(elbow: number, wrist: number) {
      const tip = target(start + elbow + wrist * 0.4, 399 - wrist * (0.2 + 0.02 * wrist));
      tip.x += wrist * 0.1;
      return tip;
    },
  };
}

describe('오른팔 측면에서 손끝 목표 따라가기', () => {
  it('관절 경계와 중간 자세를 역산한다. 각도의 부호가 바뀌는 곳에서도 같은 해를 구한다', () => {
    for (const start of [17, 177]) {
      const model = fixture(start), ik = createHandIK(model);
      for (const elbow of [0, 0.005, 3, 37.673, 74.999, 75]) {
        for (const wrist of [0, 0.005, 11.307, 25.999, 26]) {
          const { y, z } = model.tipAt(elbow, wrist), result = ik.solve(y, z);
          expect(result.elbow).toBeCloseTo(elbow, 7);
          expect(result.wrist).toBeCloseTo(wrist, 7);
          expect(result.reached).toBe(true);
          expect(result.error).toBeLessThan(1e-7);
          expect(result.tip).toEqual(model.tipAt(result.elbow, result.wrist));
        }
      }
    }
  });

  it('범위 밖에서 방향과 거리를 차례로 제한하고 실제 손끝의 평면 오차를 돌려준다', () => {
    const ik = createHandIK(fixture());
    for (const [angle, radius, elbow, wrist] of [
      [0, 330, 0, 0], [120, 490, 75, 26],
      [21, 370, 0, 10], [96, 430, 75, 10],
      [50, 470, 33, 0], [50, 360, 22.6, 26],
    ]) {
      const { y, z } = target(angle, radius);
      const result = ik.solve(y, z);
      expect(result.elbow).toBeCloseTo(elbow);
      expect(result.wrist).toBeCloseTo(wrist);
      expect(result.reached).toBe(false);
      expect(result.error).toBeCloseTo(Math.hypot(y - result.tip.y, z - result.tip.z), 8);
    }
  });

  it('팔꿈치 중심을 통과하거나 정반대 방향으로 돌아가도 자세가 뒤집히지 않는다', () => {
    const ik = createHandIK(fixture());
    for (const distance of [0, 430]) {
      const { y, z } = target(17 + (75 + 26 * 0.4) / 2 + 180, distance);
      const center = ik.solve(y, z);
      for (const delta of [-0.001, 0.001]) {
        const result = ik.solve(y + delta, z - delta);
        expect(result.reached).toBe(false);
        expect(result.tip.distanceTo(center.tip)).toBeLessThan(0.01);
        expect(Math.abs(result.elbow - center.elbow)).toBeLessThan(0.001);
        expect(result.wrist).toBe(center.wrist);
      }
      expect(ik.solve(y, z)).toEqual(center);
    }
  });

  it('관절 제한을 넘었다 돌아오면 같은 방향에서 연속적으로 도달 상태를 회복한다', () => {
    const ik = createHandIK(fixture());
    for (const angle of [21, 50, 96]) {
      const solve = (r: number) => {
        const { y, z } = target(angle, r);
        return ik.solve(y, z);
      };
      const path = Array.from({ length: 301 }, (_, i) => solve(375 + i / 10));
      expect(path[0].reached).toBe(false);
      expect(path.some(s => s.reached)).toBe(true);
      expect(path.at(-1)?.reached).toBe(false);
      for (let i = path.length - 1; i > 0; i--) {
        const next = path[i - 1], result = solve(375 + i / 10);
        expect(result).toEqual(path[i]);
        expect(result.tip.distanceTo(next.tip)).toBeLessThan(0.12);
        expect(Math.abs(result.elbow - next.elbow)).toBeLessThan(0.2);
        expect(Math.abs(result.wrist - next.wrist)).toBeLessThan(0.5);
      }
    }
  });

  it('좌표 오류와 손목을 굽혀도 반경이 변하지 않는 모델을 거부한다', () => {
    const ik = createHandIK(fixture());
    expect(() => ik.solve(NaN, 0)).toThrow();
    expect(() => ik.solve(0, Infinity)).toThrow();
    expect(() => createHandIK({ pivot, tipAt: () => target(0, 399) })).toThrow();
  });
});
