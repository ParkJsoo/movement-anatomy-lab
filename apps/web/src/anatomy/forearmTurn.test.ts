import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { commonPalm } from './elbowEditions';
import { createForearmTurn } from './forearmTurn';
import type { MotionClip } from './motion';

const counts: Record<string, number> = {
  FJ1478: 2552, FJ1486: 848, FJ1487: 6534, FJ3349: 388, FJ3327: 197,
  FJ3384: 3, FJ3362: 3, FJ3368: 3, FJ3391: 3, FJ1477: 3, FJ1512: 3,
};
const muscles = ['FJ1477', 'FJ1512', 'FJ1486', 'FJ1487', 'FJ1478'];
const insertion = new Vector3(-227, 1010, 81);
const distal = new Vector3(-277, 823, 120);
const thumb = new Vector3(-310, 751, 154);

// Synthetic co-located landmarks isolate relative attachment drift from
// changes in hand position. Never request poses from the flexion sequence.
function fixture(): MotionClip {
  const ids = [...Object.keys(counts), ...Array.from({length: 26}, (_, i) => 'hand-' + i)];
  return {
    identity: {
      clip: 'elbow-wrist-original-bf2c3d8c0dcdb9ca0e1a47826db6af4cb7efa48d504b687517264ba744b63f80',
      asset: 'bp3d4-elbow-e45bf2d031f3a378',
      explanation: 'elbow-flexion-a82d80a4a5709c1eaf8536b503b019216c7df1a79b84a5c3b2d8086dd5266659',
    },
    frameCount: 121, fps: 24, bounds: [[-320, 700, 0], [0, 1300, 210]],
    structures: ids.map(id => ({
      id, name: id, count: counts[id] ?? 3, layer: muscles.includes(id) ? 'superficial' : 'bones',
      indices: [0, 1, 2], bounds: [[-320, 700, 0], [0, 1300, 210]],
    })),
    writeWorldPositions(id, frame, out) {
      if (frame !== 0) throw Error('잘못된 기준 자세');
      const start = id === 'FJ3327' ? thumb : new Vector3(-207, 1130, 80);
      for (let i = 0; i < out.length; i += 3) start.toArray(out, i);
      if (id === 'FJ3349' || id === 'FJ1478') insertion.toArray(out, 3 * 74);
      if (id === 'FJ3349' || id === 'FJ1487') distal.toArray(out, 3 * 48);
    },
  };
}

function setup() {
  const pose = createForearmTurn(fixture());
  const read = (id: string, angle: number, index = 0) => {
    const out = new Float32Array(counts[id] * 3);
    pose.write(id, angle, out);
    return new Vector3().fromArray(out, index * 3);
  };
  return { pose, read };
}

describe('오른쪽 아래팔 회전', () => {
  it('손 방향이 다른 판본과 보정 표면의 정점 수가 바뀐 자료를 거부한다', () => {
    const clip = fixture();
    expect(() => createForearmTurn({ ...clip, identity: { ...clip.identity, clip: 'thumb-up' } })).toThrow();
    clip.structures.find(s => s.id === 'FJ1486')!.count--;
    expect(() => createForearmTurn(clip)).toThrow();
  });

  it('재제작한 부착 영역은 노뼈에 고정하고 절단부에서 연결부까지 회전 보정을 이어 간다', () => {
    const clip = fixture();
    clip.identity = commonPalm.identity;
    expect(() => createForearmTurn(clip)).toThrow();
    clip.structures.find(s => s.id === 'FJ1478')!.count = commonPalm.count;
    const markers = [45, 35, 2667, 2677, 2581];
    // Rest and 26° positions at the cut and both ends of one column of
    // the loft, in model mm from the collision-checked palm-up reference.
    const seam = [
      [10, [-221.268784, 1011.467468, 84.653381], [-218.972626, 1010.477417, 81.930130]],
      [2691, [-224.891281, 1007.527344, 83.329964], [-222.020721, 1006.364624, 80.005707]],
      [2859, [-221.607941, 1010.956543, 84.467720], [-219.222183, 1009.926392, 81.578423]],
    ] as const;
    const write = clip.writeWorldPositions;
    clip.writeWorldPositions = (id, frame, out) => {
      write(id, frame, out);
      if (id !== 'FJ1478') return;
      for (const i of markers) insertion.toArray(out, 3 * i);
      for (const [i, rest] of seam) out.set(rest, 3 * i);
    };
    const pose = createForearmTurn(clip);
    const tendon = new Float32Array(commonPalm.count * 3), radius = new Float32Array(counts.FJ3349 * 3);
    for (const a of [0, 15.25, 26, 13, 0]) {
      pose.write('FJ3349', a, radius);
      pose.write('FJ1478', a, tendon);
      const near = new Vector3().fromArray(radius, 3 * 74);
      for (const i of markers) expect(new Vector3().fromArray(tendon, 3 * i)).toEqual(near);
      if (a === 26 || !a) for (const [i, rest, end] of seam) {
        const expected = new Vector3().fromArray(a ? end : rest);
        expect(new Vector3().fromArray(tendon, 3 * i).distanceTo(expected)).toBeLessThan(.0002);
      }
    }
  });

  it('노뼈를 따라 긴갈래 힘줄과 위팔노근 부착부가 회전하고 손잡이도 손을 따라간다', () => {
    const { pose, read } = setup();
    for (const a of [0, 1.125, 13, 26, 19.875, 6, 0]) {
      const near = read('FJ3349', a, 74), far = read('FJ3349', a, 48);
      expect(read('FJ1478', a, 74)).toEqual(near);
      expect(read('FJ1487', a, 48)).toEqual(far);
      expect(near.distanceTo(far)).toBeCloseTo(insertion.distanceTo(distal), 3);
      const handle = read('FJ3327', a);
      expect(handle.distanceTo(pose.handleAt(a))).toBeLessThan(.0001);
      expect(handle.distanceTo(far)).toBeCloseTo(thumb.distanceTo(distal), 3);
    }
    expect(pose.handleAt(26).z).toBeGreaterThan(thumb.z + 25);
  });

  it('위팔근의 국소 보정에도 자뼈 부착부와 위팔 쪽, 짧은갈래는 제자리에 남는다', () => {
    const { read } = setup();
    for (const id of ['FJ3391', 'FJ3368', 'FJ1477', 'FJ1478', 'FJ1487', 'FJ1512'])
      expect(read(id, 26)).toEqual(read(id, 0));
    expect(read('FJ1486', 26, 347)).toEqual(read('FJ1486', 0, 347));
    const shift = (angle: number) => read('FJ1486', angle, 99).distanceTo(read('FJ1486', 0, 99));
    expect(shift(26)).toBeGreaterThan(1);
    expect(shift(13)).toBeCloseTo(shift(26) / 2, 3);
  });

  it('검수 경계를 넘기지 않고 반전과 재방문에서 누적 변형이 없다', () => {
    const { pose, read } = setup();
    expect([pose.min, pose.max]).toEqual([0, 26]);
    const mid = read('FJ1478', 14.75, 163);
    expect(read('FJ1478', 32, 163)).toEqual(read('FJ1478', 26, 163));
    expect(pose.handleAt(-5)).toEqual(pose.handleAt(0));
    expect(read('FJ1478', 14.75, 163)).toEqual(mid);
    expect(() => pose.handleAt(NaN)).toThrow();
    expect(() => read('FJ1486', Infinity)).toThrow();
    expect(() => pose.write('FJ3349', 9, new Float32Array(1))).toThrow();
    expect(() => pose.write('unknown', 9, new Float32Array(3))).toThrow();
  });
});
