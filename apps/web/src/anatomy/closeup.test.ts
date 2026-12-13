import { describe, expect, it } from 'vitest';
import { closeupRadius, jointAnchors, sameOrbit } from './closeup';
import type { Bounds } from './motion';
import type { CameraState } from './scene';

describe('운동 장면의 확대 구도', () => {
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
