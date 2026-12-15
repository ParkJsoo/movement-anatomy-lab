import { comparisonQuestions, heelTargets, savedQuestion, type HeelFocus } from './comparisonQuestions';
import { footAnchors, supportsSquatViews } from './squatViews';
import { motionMuscleFact, type MuscleSurface } from './muscleFacts';
import { selectionOnMap } from './structureLinks';
import { validDisplay, type Display } from './surfaceDisplay';
import type { Vec3 } from './content';
import { archiveCatalogs, hasPair, loadCatalog, MOTION_LAYERS, type MotionLayer, sameIdentity, type LoadedClips, type MotionClip, type MotionIdentity, type Study } from './motion';
import { PHYSIOLOGY_VERSION } from './physiology';
import type { CameraState } from './scene';

export const MOTION_SCENE_KEY = 'movement-anatomy.motion-scene.v1';

export interface MotionScene {
  version: 1; study: string; content: string; clips: [MotionIdentity, MotionIdentity];
  frame: number; variant: 0 | 1; compare: boolean; selected: string | null; layers: MotionLayer[];
  isolated?: boolean;
  display?: Display;
  muscleReference?: string;
  questionReference?: string;
  camera: CameraState | null;
  closeup?: { kind: 'joint' | 'selection' | 'pelvis' | 'support' | HeelFocus; ids: string[] };
}

export function muscleReference(atlasId: string | null | undefined, motion?: MuscleSurface) {
  const fact = motionMuscleFact(motion, atlasId);
  return fact ? JSON.stringify([atlasId ?? motion?.id, fact]) : undefined;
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
  if (study.clips.some(clip => clip.guide)) {
    content.push(study.clips.map(({ guide }) => guide && [guide.observation, guide.phases.map(phase => [
      phase.label, phase.explanation, phase.demand, Object.entries(phase.observations ?? {}).sort(([a], [b]) =>
        a < b ? -1 : a > b ? 1 : 0),
    ])]));
  }
  return JSON.stringify(content);
}

const mismatch = '저장한 운동과 버전이 현재 장면과 다릅니다. 저장 내용은 보존됩니다.';

// undefined opens a regular study, null addresses the legacy single save.
export function savedItem(params: URLSearchParams) {
  if (!params.has('saved') && !params.has('item')) return undefined;
  const item = params.get('item');
  if (params.getAll('study').length !== 1 || !params.get('study')?.trim() ||
      params.getAll('item').length + params.getAll('saved').length !== 1 ||
      (item === null ? params.get('saved') !== '1' : !item.trim()) ||
      params.has('structure') || params.has('variant')) throw Error('저장 장면 주소가 올바르지 않습니다.');
  return item;
}

function matchesEdition(scene: MotionScene, study: Study) {
  return scene.version === 1 && scene.study === study.id && scene.content === motionStudyVersion(study) &&
    Array.isArray(scene.clips) && scene.clips.length === 2 &&
    study.clips.every((clip, index) => !!scene.clips[index] && sameIdentity(clip.identity, scene.clips[index]));
}

// Decide which two clips to download from the pinned metadata. Never fall
// back to another edition on a failed file check or invalid viewing state.
export async function savedEdition(value: unknown, id: string, current: Study | undefined,
  archives: unknown, url: URL, signal: AbortSignal): Promise<{ study: Study; url: URL; archived?: string }> {
  const scene = value as MotionScene;
  if (!scene || scene.version !== 1 || scene.study !== id) throw Error(mismatch);
  if (current && matchesEdition(scene, current)) return { study: current, url };
  for (const entry of archiveCatalogs(archives, url)) {
    signal.throwIfAborted();
    const { studies } = await loadCatalog(entry.url, signal, entry.sha256);
    const study = studies.find(item => item.id === id);
    if (study && matchesEdition(scene, study)) return { study, url: entry.url, archived: entry.sha256 };
  }
  throw Error(mismatch);
}

export function validateMotionScene(value: unknown, study: Study, clips: LoadedClips): MotionScene {
  if (!value || typeof value !== 'object') throw new Error('저장 장면의 형식이 올바르지 않습니다.');
  const scene = value as MotionScene;
  if (!matchesEdition(scene, study) || !clips.every((clip, index) => !clip || sameIdentity(clip.identity, scene.clips[index])))
    throw new Error(mismatch);
  const active = clips[scene.variant];
  if ((scene.variant !== 0 && scene.variant !== 1) || !active || (scene.compare && !hasPair(clips)) ||
    !Number.isInteger(scene.frame) || scene.frame < 0 || scene.frame >= active.frameCount || typeof scene.compare !== 'boolean' ||
    !Array.isArray(scene.layers) || new Set(scene.layers).size !== scene.layers.length ||
    !scene.layers.every(layer => Object.hasOwn(MOTION_LAYERS, layer)))
    throw new Error('저장한 시점 또는 표시 설정을 열 수 없습니다.');
  if ((scene.isolated !== undefined && typeof scene.isolated !== 'boolean') || (scene.isolated && scene.selected === null))
    throw new Error('저장한 구조 단독 보기 상태를 열 수 없습니다.');
  const visible = scene.compare && hasPair(clips) ? clips : [active];
  if (scene.selected !== null && !visible.some(clip => clip.structures.some(
    structure => structure.id === scene.selected && scene.layers.includes(structure.layer))))
    throw new Error('저장한 구조가 현재 표시층에 없습니다.');
  if (scene.display !== undefined &&
      !validDisplay(scene.display, new Set(clips.flatMap(clip => clip?.structures.map(s => s.id) ?? [])), scene.selected))
    throw new Error('저장한 구조별 표시 설정이 현재 장면과 다릅니다.');
  if (scene.questionReference !== undefined && !savedQuestion(study, scene))
    throw new Error('저장한 비교 질문의 판본 또는 표시 설정이 다릅니다. 기존 장면은 보존됩니다.');
  if (scene.muscleReference !== undefined) {
    const id = scene.selected && selectionOnMap(study, clips, scene.compare ? [0,1] : [scene.variant], scene.selected);
    // The comparison panel keeps the last instance of a shared surface.
    const selection = visible.flatMap(clip => clip.structures).filter(s => s.id === scene.selected).at(-1);
    if (!selection || scene.muscleReference !== muscleReference(id, selection))
      throw new Error('저장한 근육 설명의 판본이 다릅니다. 기존 장면은 보존됩니다.');
  }
  const camera = scene.camera;
  if (camera !== null && (!camera || !vector(camera.position) || !vector(camera.target) ||
    Math.hypot(...camera.position.map((component, i) => component - camera.target[i])) < 1))
    throw new Error('저장한 관찰 각도를 열 수 없습니다.');
  if (scene.closeup !== undefined) {
    const { kind, ids } = scene.closeup ?? {};
    const shown = new Set(visible.flatMap(clip => clip.structures.filter(s =>
      scene.layers.includes(s.layer) && !scene.display?.hidden.includes(s.id)).map(s => s.id)));
    if (!camera || !Array.isArray(ids) || !ids.length || ids.length > shown.size ||
        new Set(ids).size !== ids.length || ids.some(id => !shown.has(id)) ||
        !validFocus(kind, ids, scene, study, visible))
      throw new Error('저장한 확대 위치를 확인할 수 없습니다. 기존 장면은 보존됩니다.');
  }
  return scene;
}

function validFocus(kind: NonNullable<MotionScene['closeup']>['kind'], ids: string[], scene: MotionScene,
  study: Study, clips: MotionClip[]) {
  switch (kind) {
    case 'junction':
    case 'insertion':
      return study.id === 'heel-raise' && comparisonQuestions(study).length > 0 && !scene.isolated &&
        !!scene.selected && ids.includes(scene.selected) && ids.length === heelTargets[kind].length &&
        heelTargets[kind].every((id, i) => ids[i] === id);
    case 'selection':
      return ids.length === 1 && ids[0] === scene.selected;
    case 'joint':
      return !scene.isolated && ids.every(id => study.focusStructures?.includes(id));
    case 'pelvis':
      return supportsSquatViews(study, clips) && ids.length === 1 && ids[0] === 'FJ1418' && scene.selected === ids[0];
    case 'support':
      return supportsSquatViews(study, clips) && !scene.isolated && ids.length === footAnchors.length &&
        footAnchors.every((id, i) => ids[i] === id) && !!scene.selected && ids.includes(scene.selected);
    default:
      return false;
  }
}
