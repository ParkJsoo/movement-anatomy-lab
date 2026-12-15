import { expect, it } from 'vitest';
import { calfLink } from './calfReference';
import reference from './calfReference.json';
import { comparisonQuestions } from './comparisonQuestions';
import { deviationEntryAngle } from './deviationEntry';
import { fittedPalm, fittedThumb } from './elbowEditions';
import { supportsElbow, supportsNeutral } from './elbowPose';
import type { MotionIdentity, MotionSource, Study } from './motion';
import {
  calfSurfaces, deviationSurfaces, elbowSurfaces, precisionSurfaces, squatContact, squatSurfaces, tricepsSurfaces, wristSurfaces,
} from './surfaceEditions';
import { supportsWrist, wristCondition } from './wristPose';

function source(surface: {manifest: string; clip?: string}, label: string, base?: MotionIdentity): MotionSource {
  return {
    identity: { asset: base?.asset ?? 'fixture', explanation: base?.explanation ?? 'fixture',
      clip: surface.clip ?? 'fixture' },
    manifestSha256: surface.manifest, starts: [0, 1, 48, 65, 120],
    manifest: 'fixture/manifest.json', label, condition: label,
  };
}

function study(id: string, first: MotionSource, second: MotionSource, phases = ''): Study {
  return {
    id, clips: [first, second], label: id, region: '', observation: '', attributions: [],
    focusStructures: ['FJ3381'],
    phases: phases.split('/').map(label => ({label, explanation: label})),
  };
}

it('새 팔꿈치 두 조건과 보관 조건을 섞으면 직접 비교와 질문이 함께 닫힌다', () => {
  const first = source(elbowSurfaces[0], '회외 방향 · 손바닥 위', fittedPalm.identity);
  const second = source(elbowSurfaces[1], '중립에 가까운 자세 · 엄지 위', fittedThumb.identity);
  const current = study('elbow-flexion', first, second, '시작/굽힘/상단/펴기/종료');
  expect(supportsNeutral(current)).toBe(true);
  expect(comparisonQuestions(current)).toHaveLength(2);
  const previous = { ...second, manifestSha256: fittedThumb.manifest, identity: fittedThumb.identity };
  const mixed: Study = { ...current, clips: [first, previous] };
  expect(supportsNeutral(mixed)).toBe(false);
  expect(comparisonQuestions(mixed)).toEqual([]);
});

it('시작 자세가 유지된 새 뒤꿈치 들기 자료만 해당 판본의 운동과 연결한다', () => {
  const first = source(calfSurfaces[0], '서서 · 무릎 폄', reference.poses.standing.identity);
  const second = source(calfSurfaces[1], '앉아서 · 무릎 굽힘', reference.poses.seated.identity);
  first.atlasIndex = { manifestSha256:first.manifestSha256, links:{ FJ1405:'FJ1405' } };
  const current = study('heel-raise', first, second, '시작/상승/상단/하강/종료');
  expect(calfLink(current, 'standing', 'FJ1405')?.get('variant')).toBe(first.manifestSha256);
  expect(comparisonQuestions(current)).toHaveLength(3);
  const old = { ...first, identity: reference.poses.standing.identity };
  expect(calfLink({...current, clips:[old,second]}, 'standing', 'FJ1405')).toBeUndefined();
});

it('손목 굽힘과 폄은 정확한 동작과 방향을 쌍으로 확인한다', () => {
  const base = {asset:'bp3d4-wrist-five-e4dd05e38bdacfcf', explanation:'wrist-motion-five-d83713669cfa199f', clip:''};
  const a = source(wristSurfaces[0], '굽힘', base);
  const b = source(wristSurfaces[1], '폄', base);
  expect(supportsWrist(study('wrist-motion', a, b))).toBe(true);
  expect(supportsWrist(study('wrist-motion', b, a))).toBe(false);
  expect(supportsWrist(study('wrist-motion', a, {...b, identity:a.identity}))).toBe(false);
  expect(wristCondition(a.identity)).toBe(0);
  expect(wristCondition(b.identity)).toBe(1);
  expect(wristCondition({...a.identity, asset:'other'})).toBe(-1);
});

it('새 기울이기 각도와 스쿼트 질문은 조건 순서를 확인한다', () => {
  const a = source(deviationSurfaces[0], '노쪽');
  const b = source(deviationSurfaces[1], '자쪽');
  expect(deviationEntryAngle(study('wrist-deviation',a,b),1,48)).toBe(-18);
  expect(deviationEntryAngle(study('wrist-deviation',b,a),1,48)).toBeUndefined();
  const shallow = source(squatSurfaces[0], '얕은 스쿼트');
  const deep = source(squatSurfaces[1], '깊은 스쿼트');
  const phases = '시작/하강/최저점/상승/종료';
  expect(comparisonQuestions(study('squat', shallow, deep, phases))).toHaveLength(2);
  expect(comparisonQuestions(study('squat', deep, shallow, phases))).toEqual([]);
});

it.each([
  { name: '가쪽갈래 보정판', edition: tricepsSurfaces, previous: elbowSurfaces },
  { name: '작은 면 정밀판', edition: precisionSurfaces, previous: tricepsSurfaces },
])('$name은 같은 판본의 팔꿈치 조건 두 개로만 비교한다', ({ edition, previous }) => {
  const palm = source(edition[0], '회외 방향 · 손바닥 위', fittedPalm.identity);
  const thumb = source(edition[1], '중립에 가까운 자세 · 엄지 위', fittedThumb.identity);
  const phases = '시작/굽힘/상단/펴기/종료';
  const current = study('elbow-flexion', palm, thumb, phases);
  expect(supportsElbow(current)).toBe(true);
  expect(supportsNeutral(current)).toBe(true);
  expect(comparisonQuestions(current)).toHaveLength(2);
  const older = source(previous[1], thumb.label, fittedThumb.identity);
  const mixed = study('elbow-flexion', palm, older, phases);
  // Single-palm control reads only the verified first clip, as in earlier editions.
  expect(supportsElbow(mixed)).toBe(true);
  const mismatchedPalm = { ...palm, identity: fittedPalm.identity };
  expect(supportsElbow(study('elbow-flexion', mismatchedPalm, thumb, phases))).toBe(false);
  expect(supportsNeutral(mixed)).toBe(false);
  expect(comparisonQuestions(mixed)).toEqual([]);
  expect(supportsNeutral(study('elbow-flexion', palm, { ...thumb, identity: older.identity }))).toBe(false);
});

it('부착부를 세분화한 스쿼트는 구판과 섞이거나 단계가 달라지면 질문을 열지 않는다', () => {
  const shallow = source(squatContact[0], '얕은 스쿼트');
  const deep = source(squatContact[1], '깊은 스쿼트');
  const phases = '시작/하강/최저점/상승/종료';
  expect(comparisonQuestions(study('squat', shallow, deep, phases))).toHaveLength(2);
  const old = source(squatSurfaces[1], deep.label);
  expect(comparisonQuestions(study('squat', shallow, old, phases))).toEqual([]);
  const retimed = { ...deep, starts: [0, 1, 47, 65, 120] };
  expect(comparisonQuestions(study('squat', shallow, retimed, phases))).toEqual([]);
});
