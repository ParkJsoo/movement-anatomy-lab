import { OrthographicCamera, Vector2, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { wristDrag, wristFlat, wristPath } from './wristPath';
import type { WristPose } from './wristPose';

function side(sign: 1 | -1): WristPose {
  const wrist = new Vector3(-7, -96, 27), pivot = new Vector3();
  const axis = new Vector3(-1, .13, .03).normalize().multiplyScalar(sign);
  return {
    axis, wrist, pivot, limit: 26,
    angleAt: vi.fn(frame => frame === 0 ? 0 : sign === 1 ? 11 : 19),
    handleAt(degree) {
      return wrist.clone().applyAxisAngle(axis, degree * Math.PI / 180)
        .add(new Vector3(.1, -.3, sign * .05).multiplyScalar(degree / 26));
    },
    write: vi.fn(),
  };
}
const setup = (view: Vector3) => {
  const pose = wristPath(side(1), side(-1));
  const camera = new OrthographicCamera(-200, 200, 150, -150, 1, 1000);
  camera.position.copy(view).normalize().multiplyScalar(500);
  camera.lookAt(pose.pivot);
  camera.zoom = 1.3;
  camera.updateProjectionMatrix();
  const rect = new DOMRect(12, 52, 520, 390);
  const screen = (angle: number) => {
    const q = pose.handleAt(angle).project(camera);
    return new Vector2(rect.left + (1 + q.x) * rect.width / 2, rect.top + (1 - q.y) * rect.height / 2);
  };
  return { pose, camera, rect, screen };
};

describe('손목의 기준 자세 양쪽 연결', () => {
  it('굽힘과 폄의 별도 운동 각도를 보존하고, 부호에 따라 해당 모형 하나만 사용한다', () => {
    const flex = side(1), extend = side(-1), pose = wristPath(flex, extend);
    expect(pose.angleAt(30, 0)).toBe(11);
    expect(pose.angleAt(30, 1)).toBe(-19);
    expect(pose.angleAt(0, 1)).toBe(0);
    expect(pose.handleAt(-15)).toEqual(extend.handleAt(15));
    expect(pose.handleAt(14)).toEqual(flex.handleAt(14));
    const out = new Float32Array(3);
    for (const a of [14, -15, 0, -17.25]) pose.write('FJ3354', a, out);
    expect(flex.write).toHaveBeenCalledTimes(2);
    expect(flex.write).toHaveBeenLastCalledWith('FJ3354', 0, out);
    expect(extend.write).toHaveBeenCalledTimes(2);
    expect(extend.write).toHaveBeenLastCalledWith('FJ3354', 17.25, out);
    expect(() => wristPath(extend, flex)).toThrow();
    expect(() => wristPath(flex, flex)).toThrow();
    expect(() => wristPath(flex, { ...extend, wrist: new Vector3() })).toThrow();
  });

  it('양쪽과 비스듬한 시점에서 손잡이와 멀리 떨어진 근육을 잡아도 반전·중립·양 끝이 계속 이어진다', () => {
    for (const view of [new Vector3(-1, 0, 0), new Vector3(.8, -.2, .7), new Vector3(-.3, .1, 1)]) {
      const { pose, camera, rect, screen } = setup(view);
      expect(wristFlat(pose, camera)).toBe(false);
      for (const offset of [new Vector2(), new Vector2(18, -186)]) {
        const at = (a: number) => screen(a).add(offset);
        const set = vi.fn();
        const move = wristDrag(pose, camera, rect, at(-14.3), -14.3, set)!;
        expect(set).not.toHaveBeenCalled();
        for (const a of [-14.3, -26, 0, 20.23, 26, 0.01, -0.01, -21.5, 0, -14.3]) {
          move(at(a));
          expect(set.mock.lastCall![0]).toBeCloseTo(a, 4);
        }
        move(at(38));
        expect(set).toHaveBeenLastCalledWith(26);
        move(at(-40));
        expect(set).toHaveBeenLastCalledWith(-26);
        move(at(-14.3));
        expect(set.mock.lastCall![0]).toBeCloseTo(-14.3, 4);
      }
    }
  });

  it('호가 납작해지거나 표시 면적이 없으면 입력을 시작하지 않는다', () => {
    for (const view of [new Vector3(0,0,1), new Vector3(.1,1,0)]) {
      const { pose, camera, rect } = setup(view);
      expect(wristFlat(pose, camera)).toBe(true);
      expect(wristDrag(pose, camera, rect, new Vector2(), 0, vi.fn())).toBeNull();
    }
    const { pose, camera } = setup(new Vector3(-1,0,0));
    expect(wristDrag(pose, camera, new DOMRect(), new Vector2(), 0, vi.fn())).toBeNull();
  });
});
