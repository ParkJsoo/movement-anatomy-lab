import { wristFixed } from './wristPose';
import type { MotionClip, Study } from './motion';
import { atlasFor } from './structureLinks';

export type Part = readonly [string,string,'flex'|'extend'|null,string,string?];

const muscleParts:Part[] = [
  ['FJ1496','노쪽손목굽힘근','flex','손바닥 쪽에서 둘째 손허리뼈까지 이어져 손목 굽힘을 도와요.','flexor-carpi-radialis'],
  ['FJ1473','자쪽손목굽힘근 위팔갈래','flex','위팔뼈 안쪽에서 시작해요. 모형에서는 콩알뼈까지 이어지는 공통 힘줄을 이 갈래에 포함했어요.','flexor-carpi-ulnaris'],
  ['FJ1518','자쪽손목굽힘근 자갈래','flex','자뼈에서 시작해 위팔갈래와 함께 손목을 굽혀요. 두 갈래가 만나는 곳은 단순화했어요.','flexor-carpi-ulnaris'],
  ['FJ1489','짧은노쪽손목폄근','extend','손등 쪽에서 셋째 손허리뼈까지 이어져 손목 폄을 도와요.','extensor-carpi-radialis-brevis'],
  ['FJ1490','긴노쪽손목폄근','extend','손등 쪽에서 둘째 손허리뼈까지 이어져 손목 폄을 도와요.','extensor-carpi-radialis-longus'],
  ['FJ1472','자쪽손목폄근(일부)','extend','다섯째 손허리뼈까지 이어져 손목 폄을 도와요. 모형은 이 근육의 일부만 보여줘요.','extensor-carpi-ulnaris'],
];
const carpus = new Set(['FJ3383','FJ3374','FJ3390','FJ3382']);
// The optional catalog index is not part of the verified clip. Reject
// unrelated links even when the manifest hash in the index matches.
const handBones = new Set([...carpus,'FJ3388','FJ3389','FJ3361','FJ3367',
  'FJ3350','FJ3352','FJ3354','FJ3356','FJ3358','FJ3327','FJ3322','FJ3325','FJ3326',
  'FJ3323','FJ3303','FJ3306','FJ3292','FJ3304','FJ3198','FJ3193','FJ3196','FJ3197','FJ3194']);
// Fixed reference bones are selectable in this model. They do not
// identify the wrist when searching the atlas (e.g. the upper arm).
const supported = new Set([...handBones,...muscleParts.map(([id])=>id)]);
export function wristParts(asset: Pick<MotionClip,'structures'>): Part[] {
  return [...muscleParts,...asset.structures.filter(s=>s.layer==='bones' && (handBones.has(s.id) || wristFixed.has(s.id)))
    .map(({id,name}):Part=>[id,name.replace(/^오른쪽 /,''),null,
      wristFixed.has(id) ? '손목만 움직이도록 이 뼈를 고정했어요. 손목뼈와 손의 움직임을 비교해 보세요.' :
      carpus.has(id)
      ? '아래팔에 가까운 줄의 손목뼈예요. 옆에서 손허리뼈와 움직임의 차이를 비교해 보세요.'
      : '이 모형에서는 손허리뼈와 손가락이 함께 움직여요. 손가락 관절은 따로 굽히지 않아요.'])];
}
export function wristSelection(study:Study,ids:string[]) {
  return ids.find(id=>supported.has(id) && study.clips.every(source=>atlasFor(source,id)===id));
}
