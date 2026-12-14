import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { decodeMotion } from './motion';
import { rigidLayout } from './rigidMotion';
import { reviewedPack } from './reviewedPacks';

const identity = { clip: 'clip', asset: 'asset', explanation: 'guide' };
const source = { identity, manifestSha256: 'a'.repeat(64), manifest: 'motion-manifest.json',
  label: '회전', condition: '테스트', starts: [0, 1] };
const manifest = { identity, schemaVersion: 3, layout: rigidLayout, coordinateScale: 1,
  frameCount: 3, fps: 24, sourceManifestSha256: 'b'.repeat(64) };
const bone = { id: 'A', name: '뼈', count: 3, sourceLayer: 'bones', idx: [0, 1, 2] };
const tendon = { ...bone, id: 'B', name: '힘줄', sourceLayer: 'tendons' };
const base = [1, 0, 0, 0, 2, 0, 0, 0, 3];
const start = [0, 0, 0, 1, 0, 0, 0];
const track = [...base, ...start, 0, 0, Math.SQRT1_2, Math.SQRT1_2, 10, 20, 30, ...start];
const soft = [...base, ...base.map(x => x + .125), ...base];
const binary = (points: number[]) => {
  const data = new DataView(new ArrayBuffer(points.length * 4));
  points.forEach((value, i) => data.setFloat32(i * 4, value, true));
  return data.buffer;
};

describe('기준 형상과 뼈 회전·이동', () => {
  it('중간 최대 변위와 복귀, 앞뒤 뼈와 그 사이 힘줄의 바이트 경계를 유지한다', () => {
    const clip = decodeMotion(source, manifest, [bone, tendon, { ...bone, id: 'C' }],
      binary([...track, ...soft, ...track]));
    const dst = new Float32Array(9);
    for (const i of [0, 2]) {
      const part = clip.structures[i];
      const matrix = new Matrix4();
      const pose = clip.bonePoses!.get(part.id)!;
      pose(1, matrix);
      expect(new Vector3(1, 0, 0).applyMatrix4(matrix).toArray()).toEqual([10, 30, -21]);
      clip.writeWorldPositions(part.id, 1, dst);
      expect([...dst]).toEqual([10, 30, -21, 8, 30, -20, 10, 33, -20]);
      expect(part.bounds[0]).toEqual([0, 0, -21]);
      expect(part.bounds[1].map(Math.abs)).toEqual([10, 33, 0]);
      clip.writeWorldPositions(part.id, 0, dst);
      const first = dst.slice();
      clip.writeWorldPositions(part.id, 2, dst);
      expect(dst).toEqual(first);
      expect(() => pose(3, matrix)).toThrow();
    }
    expect(clip.bonePoses!.has('B')).toBe(false);
    expect(structuredClone(clip.structures)).toEqual(clip.structures);
    clip.writeWorldPositions('B', 1, dst);
    expect([...dst.slice(0, 3)]).toEqual([1.125, .125, -.125]);
    expect(() => clip.writeWorldPositions('A', -1, dst)).toThrow();
    expect(() => clip.writeWorldPositions('C', 1, dst.subarray(0, 6))).toThrow();
  });

  it('손상된 기준 좌표·첫 자세·회전·이동과 범위 밖 복원 좌표를 거부한다', () => {
    for (const [i, value] of [[0, NaN], [9, 1], [12, -1], [15, 1], [16, Infinity], [19, 0],
      [20, NaN], [21, 32768], [22, -Infinity], [29, NaN]]) {
      const data = [...track];
      data[i] = value;
      expect(() => decodeMotion(source, manifest, [bone], binary(data))).toThrow();
    }
  });

  it('형식·원본 지문·길이가 다르거나 복원 크기가 제한을 넘으면 거부한다', () => {
    for (const patch of [{ schemaVersion: 2 }, { layout: 'XYZ' }, { sourceManifestSha256: '' }, { coordinateScale: 2 }])
      expect(() => decodeMotion(source, { ...manifest, ...patch }, [bone], binary(track))).toThrow();
    for (const data of [track.slice(1), [...track, 0]])
      expect(() => decodeMotion(source, manifest, [bone], binary(data))).toThrow(/길이/);
    expect(() => decodeMotion(source, { ...manifest, frameCount: 10000 }, [{ ...bone, count: 1000 }],
      new ArrayBuffer(4 * (3000 + 70000)))).toThrow(/길이/);
  });

  it('검토된 뼈 판본만 정확한 원본과 연결한다', () => {
    const original = '338a687950139317b92ec7c804d931fadb73d2c231ad000a313bc52e18e56c0a';
    const packed = '2ae894c6daa038ef58ffd72bb726a5f609632e7e87833826c75e3f36360cae26';
    expect(reviewedPack(original, original)).toBe(true);
    expect(reviewedPack(packed, original)).toBe(true);
    expect(reviewedPack(packed, source.manifestSha256)).toBe(false);
    expect(reviewedPack(source.manifestSha256, original)).toBe(false);
  });
});
