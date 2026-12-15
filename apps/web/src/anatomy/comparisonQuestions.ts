import { calfSurfaces, elbowSurfaces, precisionSurfaces, squatContact, squatSurfaces, tricepsSurfaces } from './surfaceEditions';
import { fittedPalm, fittedThumb } from './elbowEditions';
import { MOTION_LAYERS, type MotionLayer, type Study, type StudyView } from './motion';
import type { MotionScene } from './motionScene';

export const heelTargets = {
  junction: ['FJ1437', 'FJ1405'],
  insertion: ['FJ1405', 'FJ3360'],
};
export type HeelFocus = keyof typeof heelTargets;
export function heelFocus(kind: string): kind is HeelFocus {
  return kind === 'junction' || kind === 'insertion';
}

export interface ComparisonQuestion {
  label: string;
  prompt: string;
  observation: string;
  limit: string;
  frame: number;
  selected: string;
  view: StudyView | 'right-front';
  layers?: MotionLayer[];
  display?: MotionScene['display'];
  focus?: MotionScene['closeup'];
}

interface Lesson {
  labels: [string, string];
  manifests: [string, string][];
  phases: string;
  questions: ComparisonQuestion[];
}

const lessons = new Map<string, Lesson>([
  ['heel-raise', {
    labels: ['서서 · 무릎 폄', '앉아서 · 무릎 굽힘'],
    manifests: [
      [calfSurfaces[0].manifest, calfSurfaces[1].manifest],
      ['2e9c75cf3637cd1cd02ab2191efd944f5121d73cc91b7c17b035a888ea97638d',
       '488e7fb61f06edab924b5df39804879720910a0c8e69c7acfea1b0555a6b973b'],
    ],
    phases: '시작/상승/상단/하강/종료',
    questions: [
      { label: '앞발 지지', prompt: '뒤꿈치가 오를 때 앞발은 어디에 남을까요?',
        observation: '갈색 선을 기준으로 앞발과 발꿈치뼈의 높이를 비교하세요.',
        limit: '무릎 자세와 지지 조건이 함께 달라집니다. 발바닥 압력은 알 수 없습니다.',
        frame: 48, selected: 'FJ3360', view: 'side' },
      { label: '근육과 힘줄', prompt: '가자미근 아래쪽은 어디로 이어질까요?',
        observation: '표층근을 걷어낸 두 장면에서 가자미근 아래쪽을 따라 아킬레스건을 찾으세요.',
        limit: '근육과 힘줄의 경계는 단순화했습니다. 색은 근활성도를 뜻하지 않습니다.',
        frame: 92, selected: 'FJ1437', view: 'back', layers: ['bones','deep','tendons'],
        focus: { kind: 'junction', ids: heelTargets.junction } },
      { label: '힘줄과 뼈', prompt: '뒤꿈치가 내려올 때 힘줄 끝은 어디에 있을까요?',
        observation: '아킬레스건 아래 끝과 발꿈치뼈 뒤쪽이 함께 움직이는지 살펴보세요.',
        limit: '모형에서 실제 부착 면적이나 힘줄에 걸리는 힘을 잴 수 없습니다.',
        frame: 92, selected: 'FJ3360', view: 'side', layers: ['bones','deep','tendons'],
        focus: { kind: 'insertion', ids: heelTargets.insertion } },
    ],
  }],
  ['elbow-flexion', {
    labels: ['회외 방향 · 손바닥 위', '중립에 가까운 자세 · 엄지 위'],
    manifests: [
      [elbowSurfaces[0].manifest, elbowSurfaces[1].manifest],
      [tricepsSurfaces[0].manifest, tricepsSurfaces[1].manifest],
      [precisionSurfaces[0].manifest, precisionSurfaces[1].manifest],
      ['2ae894c6daa038ef58ffd72bb726a5f609632e7e87833826c75e3f36360cae26',
       '990313426c47d32dae434eb481e8bd9eea52fa0cb79d48b2e1ffc7000972f560'],
      [fittedPalm.manifest, fittedThumb.manifest],
    ],
    phases: '시작/굽힘/상단/펴기/종료',
    questions: [
      { label: '손과 노뼈', prompt: '손 방향이 다르면 노뼈는 어떻게 놓일까요?',
        observation: '엄지 쪽에서 노뼈의 넓은 끝을 찾아 자뼈와의 위치 관계를 비교하세요.',
        limit: '각 조건은 처음의 아래팔 회전 자세를 유지합니다. 굽히면서 따로 돌리지 않습니다.',
        frame: 24, selected: 'FJ3349', view: 'right-front', layers: ['bones'] },
      { label: '두 갈래와 힘줄', prompt: '위팔두갈래근의 힘줄은 어느 뼈로 향할까요?',
        observation: '주변 근육을 숨겼습니다. 긴갈래를 따라 팔꿈치 앞에서 노뼈로 향하는 힘줄을 찾아보세요.',
        limit: '이 모형은 공통 힘줄을 긴갈래에 포함합니다. 두 갈래의 부착부를 따로 볼 수 없습니다.',
        display: { hidden: ['FJ1477','FJ1486','FJ1487'], faded: [] },
        frame: 24, selected: 'FJ1478', view: 'right-front', focus: { kind: 'selection', ids: ['FJ1478'] } },
    ],
  }],
  ['squat', {
    labels: ['얕은 스쿼트', '깊은 스쿼트'],
    manifests: [
      [squatSurfaces[0].manifest, squatSurfaces[1].manifest],
      [squatContact[0].manifest, squatContact[1].manifest],
      ['edf5df8349ed331b02eda8ec57258da27503b0fa7e6759a9b3e0258475c34c15',
       'e5e1858cb44f18e0a3d08c70b33a17d735c6611ae8e653f31f1c32729cd82304'],
      ['d954c82743d02052a86455101b72a2eb445b3dba6fc3be811ff57cc57578b263',
       'cf49168868c36876cbcd33cf5ab46d2dc929458bd49affcd39c79703f84cf43d'],
    ],
    phases: '시작/하강/최저점/상승/종료',
    questions: [
      { label: '골반 높이', prompt: '최저점에서 볼기뼈가 더 낮은 쪽은 어디일까요?',
        observation: '발을 기준으로 오른쪽 볼기뼈의 높이와 넙다리뼈의 기울기를 비교하세요.',
        limit: '몸통과 반대쪽 다리는 생략했습니다. 양발의 하중 분포는 알 수 없습니다.',
        frame: 48, selected: 'FJ3152', view: 'side', layers: ['bones'] },
      { label: '무릎뼈 위아래', prompt: '무릎뼈 위와 아래에는 무엇이 이어질까요?',
        observation: '무릎뼈 위의 넙다리네갈래근 힘줄과 아래의 무릎인대가 향하는 방향을 비교하세요.',
        limit: '서로 다른 표본을 맞춘 모형입니다. 조직 길이와 관절 간격을 측정할 수 없습니다.',
        frame: 48, selected: 'FJ3381', view: 'oblique', focus: { kind: 'joint', ids: ['FJ3381'] } },
    ],
  }],
]);

// Absolute poses and cropped regions are specific to these pairs. Verify
// catalog metadata separately because the motion manifest does not cover it.
export function comparisonQuestions(study: Study) {
  const lesson = lessons.get(study.id);
  if (!lesson || study.phases.map(p => p.label).join('/') !== lesson.phases ||
      (study.id === 'squat' && !study.focusStructures?.includes('FJ3381')) ||
      !lesson.manifests.some(pair => pair.every((hash, i) => hash === study.clips[i]?.manifestSha256)) ||
      !study.clips.every((clip, i) => clip.label === lesson.labels[i] && clip.starts.join('/') === '0/1/48/65/120')) return [];
  return lesson.questions;
}

const allLayers = Object.keys(MOTION_LAYERS) as MotionLayer[];
type QuestionScene = Pick<MotionScene, 'selected' | 'compare' | 'isolated' | 'layers' | 'display'>;

export function questionMatches(q: ComparisonQuestion, scene: QuestionScene) {
  const layers = q.layers ?? allLayers;
  const hidden = q.display?.hidden ?? [];
  return scene.compare && !scene.isolated && q.selected === scene.selected &&
    scene.layers.length === layers.length && layers.every(layer => scene.layers.includes(layer)) &&
    (scene.display?.hidden.length ?? 0) === hidden.length && hidden.every(id => scene.display?.hidden.includes(id));
}

// Save only authored text, independently of the pose and camera a teacher
// may have adjusted. Never display text from untrusted browser storage.
export function questionReference(q: ComparisonQuestion) {
  return JSON.stringify([q.label, q.prompt, q.observation, q.limit]);
}

export function savedQuestion(study: Study, scene: MotionScene) {
  return comparisonQuestions(study).find(q => questionReference(q) === scene.questionReference && questionMatches(q, scene));
}
