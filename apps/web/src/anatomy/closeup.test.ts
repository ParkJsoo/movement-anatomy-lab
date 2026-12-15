import { describe, expect, it } from 'vitest';
import { closeupRadius, jointAnchors, sameOrbit, shoulderView, rightFrontCamera } from './closeup';
import type { Bounds } from './motion';
import type { CameraState } from './scene';

describe('운동 장면의 확대 구도', () => {
  it.each([.55, 1, 1.9])('가로세로비 %s에서 두 팔의 경로를 같은 카메라 안에 맞춘다', aspect => {
    const boxes: Bounds[] = [[[-240,1030,50],[-140,1360,280]], [[-430,1030,30],[-140,1360,100]]];
    const { position: [cx, cy, cz] } = rightFrontCamera(boxes, aspect, 35);
    let reach = 0;
    for (const [lo, hi] of boxes) {
      for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) {
        const depth = (x - cx - z + cz) / Math.SQRT2;
        expect(depth).toBeGreaterThan(1);
        const height = depth * Math.tan(17.5 * Math.PI / 180);
        const u = (x - cx + z - cz) / Math.SQRT2;
        reach = Math.max(reach, Math.abs(u) / (height * aspect), Math.abs(y - cy) / height);
      }
    }
    expect(reach).toBeCloseTo(1 / 1.07);
  });

  it('팔을 드는 방향을 구별할 수 있는 두 조건에만 시점을 추천한다', () => {
    const forward = 'shoulder-forward-v1', lateral = 'shoulder-side-v2';
    expect(shoulderView(forward, lateral, false)).toBe('side');
    expect(shoulderView(lateral, forward, false)).toBe('front');
    expect(shoulderView(forward, lateral, true)).toBe('right-front');
    expect(shoulderView(lateral, forward, true)).toBe('right-front');
    expect(shoulderView(forward, 'unknown', false)).toBeUndefined();
    expect(shoulderView(lateral, lateral, true)).toBeUndefined();
  });

  it('긴 넙다리 근육 대신 무릎뼈를 중심으로 하고 숨겼을 때는 보이는 부착 구조를 쓴다', () => {
    const ids = ['UM_rectus', 'UM_ligament', 'UM_quadricepsTendon'];
    expect(jointAnchors([...ids, 'FJ3381'])).toEqual(['FJ3381']);
    expect(jointAnchors(ids)).toEqual(ids.slice(1));
    expect(jointAnchors(['UM_rectus'])).toEqual(['UM_rectus']);
    expect(jointAnchors(['FJ3385', 'FJ3360'])).toEqual(['FJ3385', 'FJ3360']);
  });

  it('선택 주위에 공간을 남기고 단독 보기와 긴 구조는 실제 크기를 기준으로 한다', () => {
    const leg: Bounds = [[0,0,0], [0,1000,0]];
    const small: Bounds = [[0,0,0], [0,60,0]];
    expect(closeupRadius(small, leg)).toBe(150);
    expect(closeupRadius(small)).toBeCloseTo(34.5);
    expect(closeupRadius(leg, leg)).toBeCloseTo(575);
  });

  it('회전 때 확대를 유지하고 손으로 확대한 배율이나 이동한 중심은 덮어쓰지 않는다', () => {
    const camera: CameraState = { position: [0,0,10], target: [0,0,0] };
    expect(sameOrbit(camera, {position:[10,0,0], target:[0,0,0]})).toBe(true);
    expect(sameOrbit(camera, {position:[0,0,9], target:[0,0,0]})).toBe(false);
    expect(sameOrbit(camera, {position:[1,0,10], target:[1,0,0]})).toBe(false);
  });
});
