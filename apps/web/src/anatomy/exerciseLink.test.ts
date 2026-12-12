import { describe, expect, it } from 'vitest';
import { exerciseFragment, resolveExercise } from './exerciseLink';
import type { Study } from './motion';

const study = {
  id: 'heel raise/오른쪽', phases: [{ label: '시작' }, { label: '위 + 멈춤' }],
  clips: [{ manifestSha256: 'a'.repeat(64) }, { manifestSha256: 'b'.repeat(64) }],
} as Study;
const target = { study, variant: 1, phase: 1 } as const;
const hash = exerciseFragment(target);

describe('확정 운동 연결', () => {
  it('운동, 고정된 변형, 단계만 전달하고 정렬이 달라도 같은 자세를 찾는다', () => {
    expect(resolveExercise([study], hash)).toEqual(target);
    expect(Array.from(new URLSearchParams(hash.slice(1)).keys())).toEqual(['exercise', 'variant', 'phase']);
    const swapped: Study = { ...study, clips: [study.clips[1], study.clips[0]] };
    expect(resolveExercise([swapped], hash)?.variant).toBe(0);
  });
  it('추가 정보, 중복, 없는 단계와 오래되거나 모호한 버전을 대체하지 않는다', () => {
    for (const invalid of ['', '#', hash + '&member=test', hash + '&exercise=x',
      hash.replace('b'.repeat(64), 'c'.repeat(64)), hash + 'x', hash.replace('phase=', 'item=')])
      expect(resolveExercise([study], invalid)).toBeNull();
    expect(resolveExercise([], hash)).toBeNull();
    expect(resolveExercise([{ ...study, phases: [...study.phases, study.phases[1]] }], hash)).toBeNull();
    expect(resolveExercise([{ ...study, clips: [study.clips[1], study.clips[1]] }], hash)).toBeNull();
  });
});
