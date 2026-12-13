import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createWristPose, supportsWrist } from './wristPose';
import type { MotionClip, MotionSource, Study } from './motion';

const sources = [
  ['4d8f41030d81ab8326b17bde1ef38f5a0101a360bd5657bbadb578285976e5e3',
    'wrist-flexion-ee9a0c08ac319adea72645ecd44baa10d9ee792ae26e5ddaa0014c319b3be587'],
  ['ac58f05066228b5b0c90109f4520b44ba9a7476e6772d22a8918433f54969125',
    'wrist-extension-623e91ed2101d257ac34abac3363dd050a12ac46b0a9c4263d483daf4c6767d8'],
].map(([manifestSha256, clip]): MotionSource => ({
  label: '', condition: '', manifest: 'wrist/manifest.json', manifestSha256, starts: [0, 1, 48, 65, 120],
  identity: { clip, asset: 'bp3d4-wrist-five-e4dd05e38bdacfcf', explanation: 'wrist-motion-five-d83713669cfa199f' },
}));
const study = { id: 'wrist-motion', clips: sources } as Study;
const fixed = ['FJ3368', 'FJ3349', 'FJ3391'];
const muscles = ['FJ1496', 'FJ1489', 'FJ1490', 'FJ1472', 'FJ1473', 'FJ1518'];
const carpus = ['FJ3383', 'FJ3374', 'FJ3390', 'FJ3382'];
const distal = ['FJ3354', 'FJ3325', ...Array.from({ length: 21 }, (_, i) => 'bone-' + i)];
const ids = [...fixed, ...muscles, ...carpus, ...distal];
const angle = (i: number) => 26 * (i <= 48 ? (i / 48) ** 2 : i <= 64 ? 1 : (120 - i) / 56);
const axis = new Vector3(4, -2, 1).normalize();
const points = [new Vector3(-5, 3, 1), new Vector3(5, -1, 3), new Vector3(0, -2, -4)];

// A synthetic oblique fixture with independent translations for the four groups.
function expected(id: string, condition: number, degree: number, vertex: number) {
  const p = points[vertex].clone(), sign = condition ? 1 : -1;
  if (fixed.includes(id)) return p;
  if (muscles.includes(id)) return p.addScaledVector(axis, sign * degree ** 2 / 50);
  if (id === 'FJ3374') p.add(new Vector3(4, -2, 1));
  if (id === 'FJ3382') p.add(new Vector3(0, 0, -4));
  if (id === 'FJ3325') p.add(new Vector3(0, -15, 2));
  const fraction = id === 'FJ3383' ? (condition ? .9 : .76) : distal.includes(id) ? 1 : .5;
  const shift = distal.includes(id) ? 4 : Math.min(2, carpus.indexOf(id));
  return p.applyAxisAngle(axis, sign * degree * fraction * Math.PI / 180)
    .add(new Vector3(sign * degree / 3, shift * degree / 8, 0));
}

function fixture(condition: number): MotionClip {
  return {
    identity: sources[condition].identity, frameCount: 121, fps: 24, bounds: [[-20,-30,-20],[20,30,20]],
    structures: ids.map(id => ({
      id, name: id, count: 3, layer: muscles.includes(id) ? 'superficial' : 'bones',
      indices: [0, 1, 2], bounds: [[-20,-30,-20],[20,30,20]],
    })),
    writeWorldPositions(id, frame, out) {
      if (frame > 48 && muscles.includes(id)) throw Error('복귀 표본을 보간에 사용했습니다.');
      for (let i = 0; i < 3; i++) expected(id, condition, angle(frame), i).toArray(out, i * 3);
    },
  };
}

describe('오른쪽 손목 굽힘과 폄', () => {
  it('검수된 두 조건의 순서·판본·단계와 구조를 확인한다', () => {
    expect(supportsWrist(study)).toBe(true);
    expect(supportsWrist({ ...study, id: 'wrist-deviation' })).toBe(false);
    expect(supportsWrist({ ...study, clips: [sources[1], sources[0]] })).toBe(false);
    for (const [j, source] of sources.entries()) {
      for (const wrong of [{ ...source, manifestSha256: 'a'.repeat(64) },
        { ...source, starts: [0, 1, 48, 66, 120] }, { ...source, identity: sources[1 - j].identity }]) {
        const clips: Study['clips'] = [...study.clips];
        clips[j] = wrong;
        expect(supportsWrist({ ...study, clips })).toBe(false);
      }
      const clip = fixture(j);
      expect(() => createWristPose({ ...clip, identity: { ...source.identity, asset: 'other' } })).toThrow();
      expect(() => createWristPose({ ...clip, identity: sources[1 - j].identity })).toThrow();
      expect(() => createWristPose({ ...clip, writeWorldPositions: () => {} })).toThrow();
      clip.structures.pop();
      expect(() => createWristPose(clip)).toThrow();
    }
  });

  it.each([0, 1])('조건 %i의 비스듬한 축과 셋째 손허리뼈의 회전에서 복귀까지 각도를 구한다', condition => {
    const pose = createWristPose(fixture(condition));
    expect(pose.axis.dot(axis)).toBeCloseTo(condition ? 1 : -1, 6);
    expect(pose.limit).toBe(26);
    for (let i = 0; i <= 120; i++) expect(pose.angleAt(i)).toBeCloseTo(angle(i), 4);
    for (const i of [-1, 0.5, 121]) expect(() => pose.angleAt(i)).toThrow();
  });

  it.each([0, 1])('조건 %i의 고정부·손목뼈별 이동·근육 변형·손잡이를 반전과 범위 끝에서도 보존한다', condition => {
    const pose = createWristPose(fixture(condition)), out = new Float32Array(9);
    const start = pose.wrist.clone();
    for (const requested of [-2, 13, 4.355, 17, 26, 30, 4.355, 0]) {
      const degree = Math.min(26, Math.max(0, requested));
      for (const id of ids) {
        pose.write(id, requested, out);
        const center = new Vector3();
        for (let i = 0; i < 3; i++) {
          const p = new Vector3().fromArray(out, i * 3);
          expect(p.distanceTo(expected(id, condition, degree, i))).toBeLessThan(.00002);
          center.add(p);
        }
        if (id === 'FJ3325') expect(center.divideScalar(3).distanceTo(pose.handleAt(requested))).toBeLessThan(.00001);
      }
    }
    expect(pose.wrist).toEqual(start);
    expect(() => pose.handleAt(NaN)).toThrow();
    expect(() => pose.write('unknown', 0, out)).toThrow();
    expect(() => pose.write('FJ3354', Infinity, out)).toThrow();
    expect(() => pose.write('FJ3354', 2, new Float32Array(3))).toThrow();
  });
});
