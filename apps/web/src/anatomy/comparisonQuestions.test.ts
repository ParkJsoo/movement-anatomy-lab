import { expect, it } from 'vitest';
import { comparisonQuestions, questionReference } from './comparisonQuestions';
import { focusTrack } from './focusTrack';
import type { MotionClip, Study } from './motion';
import { motionStudyVersion, validateMotionScene, type MotionScene } from './motionScene';

const source = (label: string, manifestSha256: string) => ({
  identity:{ asset:'test', clip:label, explanation:'one' }, manifest:'test', label, condition:label,
  starts:[0,1,48,65,120], manifestSha256,
});
const study: Study = {
  id:'heel-raise', label:'뒤꿈치 들기', region:'종아리', observation:'', attributions:[],
  phases:['시작','상승','상단','하강','종료'].map(label => ({ label, explanation:label })),
  clips:[
    source('서서 · 무릎 폄','2e9c75cf3637cd1cd02ab2191efd944f5121d73cc91b7c17b035a888ea97638d'),
    source('앉아서 · 무릎 굽힘','488e7fb61f06edab924b5df39804879720910a0c8e69c7acfea1b0555a6b973b'),
  ],
};

it('검수한 쌍의 판본, 조건 이름, 단계와 시작 프레임이 모두 맞아야 질문을 제공한다', () => {
  expect(comparisonQuestions(study)).toHaveLength(3);
  const [a,b] = study.clips;
  for (const other of [{...b,manifestSha256:'b'.repeat(64)}, {...b,label:a.label}, {...b,starts:[0,1,48,95,120]}]) {
    expect(comparisonQuestions({...study,clips:[a,other]})).toEqual([]);
  }
  expect(comparisonQuestions({...study,phases:study.phases.slice().reverse()})).toEqual([]);
});

function clip(i: number): MotionClip {
  return {
    identity:study.clips[i].identity, frameCount:121, fps:24, bounds:[[0,0,0],[10,200,0]],
    structures:['FJ1437','FJ1405','FJ3360'].map((id,j) => ({
      id, name:id, layer:(['deep','tendons','bones'] as const)[j], count:5, indices:[0,1,2], bounds:[[0,0,0],[10,200,0]],
    })),
    writeWorldPositions(id, frame, out) {
      const start = id === 'FJ1437' ? 100 : id === 'FJ1405' ? 20 : 0;
      for (let k=0; k<5; k++) out.set([10*i, frame + start + k*(start ? 20 : 5), 0], 3*k);
    },
  };
}

it('근육과 힘줄, 힘줄과 뼈는 다른 높이를 따라가며 표면은 그대로 둔다', () => {
  const [,junction,insertion] = comparisonQuestions(study);
  const pair: [MotionClip, MotionClip] = [clip(0),clip(1)];
  for (const [q,height] of [[junction,80],[insertion,20]] as const) {
    const track = focusTrack(study,pair,0,true,q.focus!)!;
    for (const f of [0,24,48,92,120]) {
      const [lo,hi] = track[f];
      expect((lo[0]+hi[0])/2).toBeCloseTo(5);
      expect((lo[1]+hi[1])/2).toBeCloseTo(height+f);
    }
  }
});

it('저장된 질문 본문과 비교 설정 및 확대 대상이 다르면 다른 해설로 대체하지 않는다', () => {
  const q = comparisonQuestions(study)[1];
  const pair: [MotionClip, MotionClip] = [clip(0),clip(1)];
  const scene: MotionScene = {
    version:1, study:study.id, clips:[pair[0].identity,pair[1].identity], content:motionStudyVersion(study),
    variant:0, compare:true, selected:q.selected, frame:48, layers:q.layers!, closeup:q.focus,
    camera:{position:[10,20,30],target:[0,0,0]}, questionReference:questionReference(q),
  };
  expect(validateMotionScene(scene,study,pair)).toEqual(scene);
  for (const patch of [{questionReference:'unknown'}, {compare:false}, {layers:['deep','bones']},
    {display:{hidden:['FJ1405'],faded:[]}}, {closeup:{kind:'junction',ids:['FJ1437','FJ3360']}}]) {
    expect(() => validateMotionScene({...scene,...patch},study,pair)).toThrow(/비교 질문|확대/);
  }
});
