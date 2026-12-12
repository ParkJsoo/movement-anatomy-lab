import { muscleFact } from './muscleFacts';
import { selectionOnMap } from './structureLinks';
import { validDisplay, type Display } from './surfaceDisplay';
import type { Vec3 } from './content';
import { MOTION_LAYERS, type MotionLayer, sameIdentity, type MotionClip, type MotionIdentity, type Study } from './motion';
import { PHYSIOLOGY_VERSION } from './physiology';
import type { CameraState } from './scene';

export const MOTION_SCENE_KEY = 'movement-anatomy.motion-scene.v1';

export interface MotionScene {
  version: 1; study: string; content: string; clips: [MotionIdentity, MotionIdentity];
  frame: number; variant: 0 | 1; compare: boolean; selected: string | null; layers: MotionLayer[];
  isolated?: boolean;
  display?: Display;
  muscleReference?: string;
  camera: CameraState | null;
}

export function muscleReference(atlasId: string | null | undefined) {
  const fact = muscleFact(atlasId);
  return fact ? JSON.stringify([atlasId, fact]) : undefined;
}

function vector(value: unknown): value is Vec3 {
  return Array.isArray(value) && value.length === 3 && value.every(
    component => typeof component === 'number' && Number.isFinite(component) && Math.abs(component) <= 100000);
}

export function motionStudyVersion(study: Study) {
  const content: unknown[] = [
    study.label, study.region, study.observation,
    study.phases.map(phase => phase.lessons?.length ? [phase.label, phase.explanation,
      phase.lessons.map(link => [PHYSIOLOGY_VERSION, link.id, link.prompt])] : [phase.label, phase.explanation]),
    study.clips.map(clip => [clip.manifestSha256, clip.label, clip.condition, clip.starts]),
  ];
  if (study.phases.some(phase => phase.structureNotes?.length)) {
    content.push(study.phases.map(phase => (phase.structureNotes ?? []).map(note => [
      note.structureId, note.anatomy, note.observation, note.reference.label, note.reference.url,
    ])));
  }
  if (study.comparison) content.push([study.comparison.lookFor, study.comparison.limitation]);
  return JSON.stringify(content);
}

export function validateMotionScene(value: unknown, study: Study, clips: [MotionClip, MotionClip]): MotionScene {
  if (!value || typeof value !== 'object') throw new Error('저장 장면의 형식이 올바르지 않습니다.');
  const scene = value as MotionScene;
  if (scene.version !== 1 || scene.study !== study.id || scene.content !== motionStudyVersion(study) || !Array.isArray(scene.clips) || scene.clips.length !== 2 ||
    !clips.every((clip, index) => !!scene.clips[index] && sameIdentity(clip.identity, scene.clips[index])))
    throw new Error('저장한 운동과 버전이 현재 장면과 다릅니다. 저장 내용은 보존됩니다.');
  if ((scene.variant !== 0 && scene.variant !== 1) ||
    !Number.isInteger(scene.frame) || scene.frame < 0 || scene.frame >= clips[scene.variant].frameCount || typeof scene.compare !== 'boolean' ||
    !Array.isArray(scene.layers) || new Set(scene.layers).size !== scene.layers.length ||
    !scene.layers.every(layer => Object.hasOwn(MOTION_LAYERS, layer)))
    throw new Error('저장한 시점 또는 표시 설정을 열 수 없습니다.');
  if ((scene.isolated !== undefined && typeof scene.isolated !== 'boolean') || (scene.isolated && scene.selected === null))
    throw new Error('저장한 구조 단독 보기 상태를 열 수 없습니다.');
  const visible = scene.compare ? clips : [clips[scene.variant]];
  if (scene.selected !== null && !visible.some(clip => clip.structures.some(
    structure => structure.id === scene.selected && scene.layers.includes(structure.layer))))
    throw new Error('저장한 구조가 현재 표시층에 없습니다.');
  if (scene.display !== undefined &&
      !validDisplay(scene.display, new Set(clips.flatMap(clip => clip.structures.map(s => s.id))), scene.selected))
    throw new Error('저장한 구조별 표시 설정이 현재 장면과 다릅니다.');
  if (scene.muscleReference !== undefined) {
    const id = scene.selected && selectionOnMap(study, clips, scene.compare ? [0,1] : [scene.variant], scene.selected);
    if (!id || scene.muscleReference !== muscleReference(id))
      throw new Error('저장한 근육 설명의 판본이 다릅니다. 기존 장면은 보존됩니다.');
  }
  const camera = scene.camera;
  if (camera !== null && (!camera || !vector(camera.position) || !vector(camera.target) ||
    Math.hypot(...camera.position.map((component, i) => component - camera.target[i])) < 1))
    throw new Error('저장한 관찰 각도를 열 수 없습니다.');
  return scene;
}
