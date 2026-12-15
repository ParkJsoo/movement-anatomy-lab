import { commonPalm, commonThumb, fittedPalm, fittedThumb } from './elbowEditions';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createElbowPose, supportsElbow, supportsNeutral } from './elbowPose';
import type { MotionClip, MotionSource, Study } from './motion';

const source: MotionSource = {
  manifest: 'example/manifest.json', starts: [0, 1, 48, 65, 120], condition: '손바닥 위', label: '손바닥 위',
  manifestSha256: '483ac1454a26a2c0bbd16ad3ca5799d73bdc94e8e6e8bba6562b603bf59faf88',
  identity: {
    clip: 'elbow-wrist-original-bf2c3d8c0dcdb9ca0e1a47826db6af4cb7efa48d504b687517264ba744b63f80',
    asset: 'bp3d4-elbow-e45bf2d031f3a378',
    explanation: 'elbow-flexion-a82d80a4a5709c1eaf8536b503b019216c7df1a79b84a5c3b2d8086dd5266659',
  },
};
const neutral = {
  ...source, manifestSha256: 'dcdcaf4cbd2b7134cb1f7b73b93e129fdfdc68181883605ac42f268fd11af9c3',
  identity: {
    clip: 'elbow-wrist-thumb-up-9aaf196ac9b282f63a655d4d59247a6e9fc3126b38f9fd1bbc3f72be671f082b',
    asset: 'bp3d4-elbow-39fec68d3a992fc0',
    explanation: source.identity.explanation,
  },
};
const alternate = { ...source, manifestSha256: 'a'.repeat(64), identity: { ...source.identity, clip: 'other' } };
const study = { id: 'elbow-flexion', clips: [source, alternate] } as Study;
const muscles = ['FJ1478', 'FJ1512', 'FJ1486', 'FJ1487', 'FJ1477'];
const fixed = ['FJ3384', 'FJ3362', 'FJ3368'];
const moving = ['FJ3391', 'FJ3349', 'FJ3374', ...Array.from({ length: 26 }, (_, i) => 'hand-' + i)];
const anchor = new Vector3(5, 20, -12);
const xAxis = new Vector3(-1, 0, 0);
const angle = (frame: number) => 75 * (frame <= 48 ? (frame / 48) ** 2 : frame <= 64 ? 1 : (120 - frame) / 56);
const initial = [new Vector3(5, 6, -12), new Vector3(7, -90, -4), new Vector3(5, -90, -12)];
function fixture(thumb = false): MotionClip {
  return {
    identity: thumb ? neutral.identity : source.identity, frameCount: 121, fps: 24, bounds: [[0, -100, -12], [10, 20, 100]],
    structures: [...fixed, ...moving, ...muscles].map(id => ({
      id, name: id, count: id === 'FJ1478' ? (thumb ? 11863 : 2552) : 3, layer: muscles.includes(id) ? 'superficial' : 'bones',
      indices: [0, 1, 2], bounds: [[0, -100, -12], [10, 20, 100]],
    })),
    writeWorldPositions(id, frame, out) {
      const deg = angle(frame);
      initial.forEach((point, i) => {
        const p = point.clone();
        if (moving.includes(id)) p.sub(anchor).applyAxisAngle(xAxis, deg * Math.PI / 180).add(anchor);
        if (muscles.includes(id)) {
          if (frame > 48) throw Error('복귀 표본은 근육을 만드는 데 사용하지 않는다.');
          p.x += deg ** 2 / 10 + (thumb ? 3 : 0);
        }
        p.toArray(out, 3 * i);
      });
    },
  };
}

describe('오른쪽 팔꿈치 각도별 자세', () => {
  it('공통 부착 영역을 사용하는 두 조건만 한 쌍으로 열고 다른 판본과 섞지 않는다', () => {
    const palm = { ...source, manifestSha256: commonPalm.manifest, identity: commonPalm.identity };
    const thumb = { ...neutral, manifestSha256: commonThumb.manifest, identity: commonThumb.identity };
    expect(supportsNeutral({ ...study, clips: [palm, thumb] })).toBe(true);
    expect(supportsNeutral({ ...study, clips: [source, thumb] })).toBe(false);
    expect(supportsNeutral({ ...study, clips: [palm, neutral] })).toBe(false);
    expect(supportsElbow({ ...study, clips: [{ ...palm, manifestSha256: source.manifestSha256 }, thumb] })).toBe(false);
    const fitted = { ...source, manifestSha256: fittedPalm.manifest, identity: fittedPalm.identity };
    const other = { ...neutral, manifestSha256: fittedThumb.manifest, identity: fittedThumb.identity };
    expect(supportsNeutral({ ...study, clips: [fitted, other] })).toBe(true);
    expect(supportsNeutral({ ...study, clips: [palm, other] })).toBe(false);
    expect(supportsNeutral({ ...study, clips: [fitted, thumb] })).toBe(false);
    expect(supportsElbow({ ...study, clips: [{ ...fitted, identity:palm.identity }, other] })).toBe(false);
    for (const edition of [commonPalm, commonThumb, fittedPalm, fittedThumb]) {
      const clip = fixture(edition === commonThumb || edition === fittedThumb);
      clip.identity = edition.identity;
      expect(() => createElbowPose(clip)).toThrow();
      clip.structures.find(s => s.id === 'FJ1478')!.count = edition.count;
      const out = new Float32Array(edition.count * 3);
      createElbowPose(clip).write('FJ1478', 37.5, out);
      expect(out.every(Number.isFinite)).toBe(true);
    }
  });

  it('검수된 손바닥 위 판본만 허용하고 조건을 추측하지 않는다', () => {
    expect(supportsElbow(study)).toBe(true);
    expect(supportsElbow({ ...study, id: 'other' })).toBe(false);
    for (const wrong of [alternate, { ...source, manifestSha256: alternate.manifestSha256 },
      { ...source, starts: [0, 1, 49, 65, 120] }, { ...source, identity: alternate.identity }])
      expect(supportsElbow({ ...study, clips: [wrong, source] })).toBe(false);
    expect(() => createElbowPose({ ...fixture(), identity: alternate.identity })).toThrow();
    const bad = fixture();
    bad.structures.pop();
    expect(() => createElbowPose(bad)).toThrow();
    expect(() => createElbowPose({ ...fixture(), writeWorldPositions: () => {} })).toThrow();
  });

  it('두 판본의 해시와 단계, 쪽이 맞을 때만 엄지를 위로 향한 조건을 연다', () => {
    expect(supportsNeutral({ ...study, clips: [source, neutral] })).toBe(true);
    expect(supportsNeutral({ ...study, clips: [alternate, neutral] })).toBe(false);
    for (const wrong of [alternate, source, { ...neutral, manifestSha256: source.manifestSha256 },
      { ...neutral, starts: [0, 1, 47, 65, 120] }, { ...neutral, identity: source.identity }]) {
      const changed: Study = { ...study, clips: [source, wrong] };
      expect(supportsNeutral(changed)).toBe(false);
      expect(supportsElbow(changed)).toBe(true);
    }
    expect(() => createElbowPose({ ...fixture(), identity: neutral.identity })).toThrow();
    expect(() => createElbowPose({ ...fixture(true), identity: source.identity })).toThrow();
  });

  it('굽힘량과 선택이 같아도 긴갈래 좌표는 손 방향별로 따로 읽는다', () => {
    const first = createElbowPose(fixture()), second = createElbowPose(fixture(true));
    const a = new Float32Array(2552 * 3), b = new Float32Array(11863 * 3);
    expect(() => second.write('FJ1478', 32, a)).toThrow();
    expect(() => first.write('FJ1478', 32, b)).toThrow();
    for (const deg of [0, 17, 32.125, 58, 75, 17]) {
      first.write('FJ1478', deg, a);
      second.write('FJ1478', deg, b);
      expect(b[0] - a[0]).toBeCloseTo(3, 4);
      first.write('FJ1478', deg, a);
      expect(a[0]).toBeCloseTo(5 + deg ** 2 / 10, 4);
    }
  });

  it('굽힘·유지·복귀의 모든 프레임을 자뼈의 실제 회전으로 바꾼다', () => {
    const pose = createElbowPose(fixture());
    expect(pose.pivot.distanceTo(anchor)).toBeLessThan(1e-5);
    for (let i = 0; i <= 120; i++) expect(pose.angleAt(i)).toBeCloseTo(angle(i), 5);
    for (const i of [-1, 2.7, 121]) expect(() => pose.angleAt(i)).toThrow();
  });

  it('세 뼈는 고정하고 손목과 29개 뼈를 한 축에서 같은 각도만큼 돌린다', () => {
    const clip = fixture(), pose = createElbowPose(clip), out = new Float32Array(9);
    const wrist = pose.wrist.clone();
    for (const deg of [0, 17, 32, 58, 75, 30.02398, 17, 0]) {
      for (const id of [...moving, ...fixed]) {
        pose.write(id, deg, out);
        initial.forEach((p, i) => {
          const expected = fixed.includes(id) ? p : p.clone().sub(anchor).applyAxisAngle(xAxis, deg * Math.PI / 180).add(anchor);
          expect(new Vector3().fromArray(out, 3 * i).distanceTo(expected)).toBeLessThan(1e-5);
        });
      }
      pose.write('FJ3374', deg, out);
      const center = new Vector3();
      for (let i = 0; i < 9; i += 3) center.add(new Vector3().fromArray(out, i));
      expect(center.divideScalar(3).distanceTo(pose.rotate(wrist, deg))).toBeLessThan(1e-5);
      expect(pose.rotate(pose.rotate(wrist, deg), -deg).distanceTo(wrist)).toBeLessThan(1e-8);
      expect(pose.wrist).toEqual(wrist);
    }
  });

  it('불균등 간격의 근육 표본을 3차 보간하고 반전과 한계에서도 자세를 재현한다', () => {
    const pose = createElbowPose(fixture());
    for (const id of muscles) {
      const out = new Float32Array(id === 'FJ1478' ? 2552 * 3 : 9);
      for (const deg of [75, 32.1234, 32, 17, 0, 17, 32.1234]) {
        pose.write(id, deg, out);
        expect(out[0]).toBeCloseTo(5 + deg ** 2 / 10, 4);
      }
    }
    for (const id of [...muscles, ...moving]) {
      const out = new Float32Array(id === 'FJ1478' ? 2552 * 3 : 9);
      for (const [deg, clamped] of [[-1, 0], [130, 75]]) {
        pose.write(id, deg, out);
        const copy = out.slice();
        pose.write(id, clamped, out);
        expect(out).toEqual(copy);
      }
    }
    expect(() => pose.write('FJ1486', NaN, new Float32Array(9))).toThrow();
    expect(() => pose.write('FJ1478', 0, new Float32Array(3))).toThrow();
    expect(() => pose.write('unknown', 0, new Float32Array(9))).toThrow();
  });
});
