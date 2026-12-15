import { bursaTopics } from './bursaTopics';
import { mallet } from './malletFinger';
import { insertionTopics } from './insertionTopics';
import { thumbSheath } from './thumbSheath';
import { axialTopics } from './axialTopics';
import { kneeTopics } from './kneeTopics';
import { footTopics } from './footTopics';
import type { BodyAreaId } from './bodyAreas';
import type { Vec3 } from './content';

export interface Condition {
  id: string; title: string; area: BodyAreaId; location: string;
  structures: string[]; highlight: string; target: Vec3; direction: Vec3;
  overlay: string; contrast: [string, string]; detailDirection?: Vec3;
  fade?: string[]; hide?: string[];
  span: number; detail: number; mechanism: string; symptom: string;
  steps: [string,string,string]; source: string; study?: string;
}

export const conditions: Condition[] = __DEMO__ ? [] : [
  ...axialTopics,
  ...kneeTopics,
  ...footTopics,
  {
    id: 'tennis', overlay: '공통폄근힘줄 섬유',
    contrast: ['팔꿈치 바깥쪽의 섬유가 나란히 이어집니다.', '일부 섬유가 벌어진 미세 손상 예입니다.'],
    title: '테니스엘보', area: 'elbow', location: '팔꿈치 바깥쪽 · 가쪽위관절융기',
    structures: ['FJ3368','FJ3349','FJ3391','FJ1489'], highlight: 'FJ1489',
    target: [-233,1060,54], direction: [-1,0,-0.52], span: 180, detail: 57,
    mechanism: '손목을 펴거나 물건을 쥐는 일을 반복할 때 아래팔 폄근의 공통 힘줄에 부담이 쌓일 수 있습니다. 특히 짧은노쪽손목폄근과 관련이 깊습니다.',
    symptom: '팔꿈치 바깥이 아프거나 물건을 쥘 때 통증이 나타날 수 있습니다.',
    steps: ['노뼈 쪽에 있는 짧은노쪽손목폄근을 찾으세요.', '위팔뼈 바깥쪽에서 시작하는 부분을 확대했습니다.', '주황색 섬유 사이에 틈이 벌어집니다. 힘줄에 생길 수 있는 미세 손상을 크게 그린 예입니다.'],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/tennis-elbow-lateral-epicondylitis/',
  },
  {
    id: 'golf', overlay: '공통굽힘근힘줄 섬유',
    contrast: ['팔꿈치 안쪽의 섬유가 나란히 이어집니다.', '힘줄 일부에 틈이 보이는 손상 예입니다.'],
    title: '골프엘보', area: 'elbow', location: '팔꿈치 안쪽 · 안쪽위관절융기',
    structures: ['FJ3368','FJ3349','FJ3391','FJ1474','FJ1496'], highlight: 'FJ1496',
    target: [-188,1049,76], direction: [1,0,0.55], span: 180, detail: 57,
    mechanism: '손목을 굽히거나 아래팔을 안쪽으로 돌리는 동작을 반복할 때 굽힘근과 엎침근이 시작하는 힘줄에 부담이 쌓일 수 있습니다.',
    symptom: '팔꿈치 안쪽이 아프고, 손목을 굽히거나 물건을 쥘 때 통증이 심해질 수 있습니다.',
    steps: ['노쪽손목굽힘근과 그 옆의 원엎침근을 보세요.', '위팔뼈 안쪽에서 두 근육이 시작하는 부근입니다.', '주황색 섬유 일부가 벌어집니다. 공통 힘줄에 생길 수 있는 부분 손상을 확대해 표현했습니다.'],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/medial-epicondylitis-golfers-elbow/',
  },
  {
    id: 'slap', overlay: '관절와순', hide: ['FJ3368'], detailDirection: [-1,0.26,1.43],
    contrast: ['위쪽 테두리가 관절오목에 붙어 있습니다.', '긴갈래 힘줄이 붙은 위쪽 테두리가 들립니다.'],
    title: 'SLAP 손상', area: 'shoulder', location: '어깨 관절와순 위쪽 · 위팔두갈래근 긴갈래 부착부',
    structures: ['FJ3384','FJ3368','FJ1478'], highlight: 'FJ1478',
    target: [-143,1316,67], direction: [-1,0.26,0.28], span: 218, detail: 64,
    mechanism: '관절와순은 어깨뼈의 얕은 관절오목을 둘러싼 테두리입니다. 위팔두갈래근 긴갈래 힘줄이 붙는 위쪽에서 앞뒤로 손상이 이어질 수 있습니다. 갑작스런 당김, 반복적인 머리 위 동작이나 나이에 따른 변화도 관련될 수 있습니다.',
    symptom: '팔을 머리 위로 들 때 아프거나 어깨에 걸리는 느낌이 들 수 있습니다.',
    steps: ['어깨뼈와 위팔뼈 사이에서 긴갈래 힘줄의 위치를 보세요.', '위팔뼈를 숨겼습니다. 주황색 테두리 위쪽에 긴갈래 힘줄이 이어집니다.', '위쪽 테두리와 힘줄 부착부가 함께 들리는 Ⅱ형 손상의 예입니다. 모든 SLAP 손상이 같은 모습은 아닙니다.'],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/slap-tears/',
    study: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4965366/',
  },
  {
    id: 'carpal', overlay: '정중신경', detailDirection: [-1,0,0.08],
    contrast: ['신경의 굵기가 비교적 고릅니다.', '손목굴 안에서 신경이 납작해집니다.'],
    title: '손목터널증후군', area: 'wrist-hand', location: '손바닥 쪽 손목 · 손목굴 속 정중신경',
    structures: ['FJ3349','FJ3391','FJ3383','FJ3374','FJ3390','FJ3382','FJ3388','FJ3389','FJ3361','FJ3367','FJ1471','FJ1497','FJ1498'],
    highlight: 'FJ1471', target: [-254,794,133], direction: [-0.45,-0.36,1], span: 104, detail: 54,
    mechanism: '손목뼈와 그 위를 덮는 띠가 좁은 통로를 만듭니다. 이 안에서 힘줄 주변 조직이 붓거나 공간이 좁아지면 손가락으로 가는 정중신경이 눌릴 수 있습니다.',
    symptom: '엄지·검지·중지와 약지의 엄지 쪽 절반이 저리거나 감각이 둔해질 수 있습니다. 밤에 두드러지기도 합니다.',
    steps: ['손바닥 쪽에서 손목굴을 덮은 굽힘근지지띠를 보세요.', '옆에서 정중신경이 보이도록 주변을 반투명하게 했습니다. 굽힘힘줄은 일부만 표시합니다.', '주황색 정중신경의 가운데가 눌려 양 끝보다 가늘어지는 모습을 보세요.'],
    source: 'https://orthoinfo.aaos.org/en/diseases--conditions/carpal-tunnel-syndrome/',
    study: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13431044/',
  },
  thumbSheath, ...insertionTopics, ...bursaTopics, mallet,
];

export function conditionAt(id: string | null) {
  return conditions.find(item => item.id === id);
}

// Only reviewed cross-region links belong here. Guide structures also include background bones.
export function directConditionFor(selected: string | null): Condition | undefined {
  if (selected !== 'FJ1478') return undefined;
  const slap = conditionAt('slap');
  return slap?.highlight === selected && slap.structures.includes(selected) ? slap : undefined;
}

export function stages(frame: number) {
  const ease = (x: number) => {
    const t = Math.min(1, Math.max(0,x));
    return t*t*(3-2*t);
  };
  return { zoom: ease((frame-10)/36), change: ease((frame-72)/38), step: frame < 46 ? 0 : frame < 73 ? 1 : 2 };
}
