import { describe, expect, it } from 'vitest';
import { closeupRadius, jointAnchors, sameOrbit, recommendedView, rightFrontCamera } from './closeup';
import type { Bounds, MotionSource } from './motion';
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

  const source = (clip: string, guided = true): MotionSource => ({
    identity: { clip, asset: 'test', explanation: 'test' },
    manifest: 'manifest.json', manifestSha256: 'a'.repeat(64), label: clip, condition: clip, starts: [0],
    guide: guided ? { observation: '관찰', phases: [] } : undefined,
  });

  it.each([
    ['shoulder-elevation', 'shoulder-forward-v1', 'shoulder-side-v2', 'front'],
    ['trunk-bending', 'trunk-flexion-v1', 'trunk-side-v2', 'back'],
  ])('%s에서 단독 방향과 두 경로를 함께 볼 시점을 구별한다', (id, forward, lateral, sideView) => {
    const a = source(forward), b = source(lateral);
    const study = { id, clips: [a, b] as [MotionSource, MotionSource] };
    expect(recommendedView(study, 0, false)).toBe('side');
    expect(recommendedView(study, 1, false)).toBe(sideView);
    expect(recommendedView(study, 0, true)).toBe('right-front');
    expect(recommendedView({ id, clips: [b, a] }, 1, true)).toBe('right-front');
    expect(recommendedView({ id, clips: [a, source('unknown')] }, 0, false)).toBeUndefined();
    expect(recommendedView({ id, clips: [b, b] }, 1, true)).toBeUndefined();
    expect(recommendedView({ ...study, id:'other' }, 0, true)).toBeUndefined();
    expect(recommendedView({ ...study, initialView:'oblique' }, 0, false)).toBeUndefined();
  });

  it('조건별 안내가 없는 몸통의 보관판은 기존 시점을 유지한다', () => {
    const id = 'trunk-bending';
    const a = source('trunk-flexion-v1', false), b = source('trunk-side-v1', false);
    expect(recommendedView({ id, clips: [a, b] }, 0, false)).toBeUndefined();
    expect(recommendedView({ id, clips: [a, b] }, 1, true)).toBeUndefined();
    expect(recommendedView({ id, clips: [source('trunk-flexion-v2'), b] }, 0, true)).toBeUndefined();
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
