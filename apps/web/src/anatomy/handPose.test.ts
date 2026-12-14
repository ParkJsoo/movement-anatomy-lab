import { commonPalm } from './elbowEditions';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { center } from './angularSamples';
import { createElbowPose } from './elbowPose';
import { createHandPose } from './handPose';
import type { MotionClip } from './motion';

const muscles = ['FJ1477', 'FJ1487', 'FJ1478', 'FJ1512', 'FJ1486'];
const fixed = ['FJ3384', 'FJ3362', 'FJ3368'];
const forearm = ['FJ3391', 'FJ3349'];
const hand = [
  'FJ3383', 'FJ3374', 'FJ3382', 'FJ3361', 'FJ3350', 'FJ3390', 'FJ3388', 'FJ3389', 'FJ3367',
  'FJ3352', 'FJ3354', 'FJ3356', 'FJ3358', 'FJ3327', 'FJ3322', 'FJ3325', 'FJ3326', 'FJ3323',
  'FJ3303', 'FJ3306', 'FJ3292', 'FJ3304', 'FJ3198', 'FJ3193', 'FJ3196', 'FJ3197', 'FJ3194',
];
const pivot = new Vector3(-208, 1042, 71.5);
const axis = new Vector3(-1, 0, 0);

// Model centroids in the palm-up and 26° wrist flexion reference poses.
const reference = [
  ['FJ3383', [-262.675241, 805.046769, 118.550234], [-262.579672, 804.68843, 118.288895]],
  ['FJ3374', [-244.938582, 802.710917, 118.024834], [-244.801945, 802.523118, 117.989053]],
  ['FJ3382', [-235.978469, 794.825471, 133.792043], [-235.279675, 798.476489, 134.894976]],
  ['FJ3390', [-237.272128, 794.93746, 121.41943], [-236.92787, 795.82197, 122.853189]],
  ['FJ3361', [-256.199554, 793.280389, 119.73168], [-256.420635, 793.542382, 123.682893]],
  ['FJ3196', [-276.739461, 660.245389, 186.575026], [-269.842468, 702.811271, 242.745698]],
] as const;

function fixture(): MotionClip {
  return {
    identity: {
      clip: 'elbow-wrist-original-bf2c3d8c0dcdb9ca0e1a47826db6af4cb7efa48d504b687517264ba744b63f80',
      asset: 'bp3d4-elbow-e45bf2d031f3a378',
      explanation: 'elbow-flexion-a82d80a4a5709c1eaf8536b503b019216c7df1a79b84a5c3b2d8086dd5266659',
    },
    frameCount: 121, fps: 24, bounds: [[-350, 640, 0], [0, 1400, 500]],
    structures: [...fixed, ...forearm, ...hand, ...muscles].map(id => ({
      id, name: id, count: id === 'FJ1478' ? 2552 : 3, layer: muscles.includes(id) ? 'superficial' : 'bones',
      indices: [0, 1, 2], bounds: [[-350, 640, 0], [0, 1400, 500]],
    })),
    writeWorldPositions(id, frame, out) {
      const degrees = 75 * (frame <= 48 ? frame / 48 : frame <= 64 ? 1 : (120 - frame) / 56);
      const xyz = reference.find(([name]) => id === name)?.[1] ?? [-220, 930, 80];
      const start = new Vector3().fromArray(xyz);
      for (const [i, offset] of [[0, -4, 5], [1, 5, 0], [-1, -1, -5]].entries()) {
        const v = start.clone().add(new Vector3().fromArray(offset));
        if (!fixed.includes(id)) v.sub(pivot).applyAxisAngle(axis, degrees * Math.PI / 180).add(pivot);
        if (muscles.includes(id)) v.x += frame;
        v.toArray(out, i * 3);
      }
    },
  };
}

describe('오른손 중지 끝마디뼈를 따라가는 연동 자세', () => {
  const clip = fixture(), elbow = createElbowPose(clip), pose = createHandPose(clip, elbow);

  it('새 합류건도 손목 각도와 관계없이 팔꿈치 굽힘을 따른다', () => {
    const data = fixture();
    data.identity = commonPalm.identity;
    data.structures.find(s => s.id === 'FJ1478')!.count = commonPalm.count;
    const bend = createElbowPose(data), linked = createHandPose(data, bend);
    const expected = new Float32Array(commonPalm.count * 3), actual = expected.slice();
    bend.write('FJ1478', 33.5, expected);
    linked.write('FJ1478', 33.5, 26, actual);
    expect(actual).toEqual(expected);
  });

  it('손목이 중립이면 모든 구조를, 손목을 굽혀도 손 이외의 구조를 그대로 보존한다', () => {
    for (const { id, count } of clip.structures) {
      const expected = new Float32Array(count * 3), actual = new Float32Array(count * 3);
      elbow.write(id, 37.25, expected);
      for (const w of hand.includes(id) ? [0] : [0, 13.3, 26]) {
        pose.write(id, 37.25, w, actual);
        expect(actual).toEqual(expected);
      }
    }
  });

  it('손목뼈별 활주와 회전을 적용한 뒤 팔꿈치를 돌리며 길이가 유지된다', () => {
    const out = new Float32Array(9);
    for (const [id, , end] of reference) {
      for (const e of [0, 37.25, 75]) {
        pose.write(id, e, 26, out);
        expect(center(out).distanceTo(elbow.rotate(new Vector3().fromArray(end), e))).toBeLessThan(.001);
        expect(new Vector3().fromArray(out).distanceTo(new Vector3().fromArray(out, 3))).toBeCloseTo(Math.sqrt(107), 3);
      }
    }
  });

  it('중지 끝마디뼈 중심과 목표점이 일치하고 손목을 굽히면 투영 반경이 줄어든다', () => {
    const out = new Float32Array(9);
    for (const e of [0, 40, 75]) {
      let radius = Infinity;
      for (let w = 0; w <= 26; w += .25) {
        pose.write('FJ3196', e, w, out);
        const tip = pose.tipAt(e, w);
        expect(tip.distanceTo(center(out))).toBeLessThan(.001);
        if (e === 40 && w === 14)
          expect(tip.distanceTo(new Vector3(-273.357492, 859.760362, 417.348074))).toBeLessThan(.001);
        const { y, z } = tip.sub(pose.pivot);
        expect(Math.hypot(y, z)).toBeLessThan(radius);
        radius = Math.hypot(y, z);
      }
    }
  });

  it('각도를 제한하고 잘못된 자료나 버퍼를 거부한다', () => {
    expect(pose.tipAt(-1, 28)).toEqual(pose.tipAt(0, 26));
    expect(pose.tipAt(90, -7)).toEqual(pose.tipAt(75, 0));
    expect(() => pose.tipAt(NaN, 0)).toThrow();
    expect(() => pose.write('FJ3196', 15, Infinity, new Float32Array(9))).toThrow();
    expect(() => pose.write('FJ3196', 15, 26, new Float32Array(8))).toThrow();
    expect(() => pose.write('other', 0, 0, new Float32Array(9))).toThrow();
    expect(() => createHandPose({ ...clip, identity: { ...clip.identity, clip: 'other' } }, elbow)).toThrow();
    expect(() => createHandPose({ ...clip, writeWorldPositions: () => {} }, elbow)).toThrow();
    const other = fixture();
    other.structures.find(s => s.id === 'FJ3196')!.id = 'other';
    expect(() => createHandPose(other, elbow)).toThrow();
  });
});
