import { commonPalm, commonThumb, fittedPalm, fittedThumb } from './elbowEditions';
import { describe, expect, it } from 'vitest';
import { attachmentGuide } from './attachmentGuide';
import type { MotionClip, MotionLayer } from './motion';

const palm = 'bp3d4-elbow-e45bf2d031f3a378';
const thumb = 'bp3d4-elbow-39fec68d3a992fc0';
const wrist = 'bp3d4-wrist-five-e4dd05e38bdacfcf';
function clip(asset: string, id: string, count: number, layer: MotionLayer = 'superficial'):
  Pick<MotionClip, 'structures' | 'identity'> {
  return {
    identity: { asset, clip: '', explanation: '' },
    structures: [{ id, name: id, layer, count, indices: [], bounds: [[0,0,0],[1,1,1]] }],
  };
}

const elbow: [string, number, number, number][] = [
  ['FJ1486', 848, 535, 347], ['FJ1477', 2895, 1164, 430], ['FJ1487', 6534, 2423, 103],
  ['FJ1512', 1851, 1847, 37],
];

describe('직접 조작 표면 경로', () => {
  it('두 합류건에서 각 판본의 경로와 기준 영역 네 모서리를 함께 고른다', () => {
    for (const [edition, first, last] of [[commonPalm, 2542, 2581], [commonThumb, 2501, 10745],
      [fittedPalm, 2542, 2581], [fittedThumb, 2501, 10745]] as const) {
      const data = { ...clip('', 'FJ1478', edition.count), identity: edition.identity };
      const guide = attachmentGuide(data, 'FJ1478')!;
      const { indices, insertion } = guide;
      expect([indices[0], indices.at(-1)]).toEqual([first, last]);
      expect(new Set(indices).size).toBe(indices.length);
      expect(new Set(insertion).size).toBe(4);
      expect([...indices, ...insertion!].every(i => Number.isInteger(i) && i >= 0 && i < edition.count)).toBe(true);
      expect(guide.partners[1]).toBe('FJ3349');
      const identity = { ...edition.identity, clip: 'other' };
      expect(attachmentGuide({ ...data, identity }, 'FJ1478')).toBeNull();
      data.structures[0].count--;
      expect(attachmentGuide(data, 'FJ1478')).toBeNull();
    }
    expect(attachmentGuide(clip(palm, 'FJ1478', 2552), 'FJ1478')?.insertion).toBeUndefined();
  });

  it('각 판본의 부착 표지부터 반대쪽 표지까지 한 표면의 정점만 참조한다', () => {
    const cases: [string, string, number, number, number][] = [
      [palm, 'FJ1478', 2552, 2542, 59], [thumb, 'FJ1478', 11863, 2542, 3980],
      [wrist, 'FJ1496', 819, 564, 28], [wrist, 'FJ1489', 1564, 1030, 65],
      [wrist, 'FJ1490', 1725, 1209, 78], [wrist, 'FJ1472', 1601, 503, 1117],
      [wrist, 'FJ1473', 1598, 1250, 70], [wrist, 'FJ1518', 1427, 978, 12],
    ];
    for (const asset of [palm, thumb]) for (const row of elbow) cases.push([asset, ...row]);
    for (const [asset, id, count, first, last] of cases) {
      const data = clip(asset, id, count, id === 'FJ1486' ? 'deep' : 'superficial');
      const guide = attachmentGuide(data, id)!;
      const ids = guide.indices;
      expect(ids.length).toBeGreaterThan(2);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every(i => Number.isInteger(i) && i >= 0 && i < count)).toBe(true);
      expect([ids[0], ids.at(-1)]).toEqual([first, last]);
      ids.pop();
      expect(attachmentGuide(data, id)!.indices.at(-1)).toBe(last);
    }
  });

  it('다른 갈래와 만나는 끝을 뼈 부착점으로 안내하지 않는다', () => {
    const short = attachmentGuide(clip(palm, 'FJ1512', 1851), 'FJ1512')!;
    expect(short.partners).toEqual(['FJ3384','FJ1478']);
    expect(attachmentGuide(clip(palm,'FJ1478',2552),'FJ1478')?.partners).toEqual(['FJ3384','FJ3349']);
    expect(short.end).toContain('긴갈래');
    const ulnar = attachmentGuide(clip(wrist, 'FJ1518', 1427), 'FJ1518')!;
    expect(ulnar.partners).toEqual(['FJ3391','FJ1473']);
    expect(ulnar.end).toContain('위팔갈래');
    expect(ulnar.detail).toContain('콩알뼈');
  });

  it('다른 판본과 정점 수 불일치, 누락된 표면, 뼈에는 표시하지 않는다', () => {
    for (const data of [
      clip('other', 'FJ1478', 2552), clip(wrist, 'FJ1478', 2552),
      clip(thumb, 'FJ1478', 2552), clip(palm, 'FJ1512', 1851),
      clip(palm, 'FJ1478', 2552, 'bones'),
    ]) expect(attachmentGuide(data, 'FJ1478')).toBeNull();
  });
});
