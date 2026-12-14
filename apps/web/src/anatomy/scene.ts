import { CLIP_VERSION, DURATION, EXPLANATION_VERSION, LAYERS, phaseAt, type Layer, type AnatomyAsset, type Vec3 } from './content';

export type CameraState = { position: Vec3; target: Vec3 };
export interface SceneState {
  schemaVersion: 1; assetVersion: string; clipVersion: string; explanationVersion: string;
  time: number; phase: string; selected: string | null; layers: Layer[];
  isolated: boolean; preview: boolean; camera: CameraState | null; fit?: boolean;
}
export const CALF_SCENE_KEY = 'movement-anatomy.calf.scene.v1';
export const SCENE_KEY = 'movement-anatomy.a0.scene.v1';
export function validateScene(value: unknown, manifest: AnatomyAsset['manifest']): SceneState {
  if (!value || typeof value !== 'object') throw new Error('저장 내용이 장면 형식이 아닙니다.');
  const s = value as SceneState;
  if (s.schemaVersion !== 1 || s.assetVersion !== manifest.assetVersion || s.clipVersion !== (manifest.clipVersion ?? CLIP_VERSION) || s.explanationVersion !== (manifest.explanationVersion ?? EXPLANATION_VERSION)) throw new Error('자산·동작·설명 버전이 달라 복원하지 않았습니다. 원래 저장 내용은 보존됩니다.');
  if (typeof s.time !== 'number' || !Number.isFinite(s.time) || s.time < 0 || s.time > DURATION || s.phase !== phaseAt(s.time).id) throw new Error('저장 시점 또는 단계가 현재 장면과 맞지 않습니다.');
  const structure = manifest.structures.find(x => x.id === s.selected);
  if (s.selected !== null && !structure) throw new Error('저장한 구조가 현재 자산에 없습니다.');
  if (!Array.isArray(s.layers) || new Set(s.layers).size !== s.layers.length || !s.layers.every(x => Object.hasOwn(LAYERS, x))) throw new Error('저장한 표시층을 지원하지 않습니다.');
  if (typeof s.isolated !== 'boolean' || typeof s.preview !== 'boolean' || (!s.preview && s.time !== 0) || (s.isolated && !structure) || (structure && !s.layers.includes(structure.layer))) throw new Error('저장한 선택·표시 상태가 일치하지 않습니다.');
  if (s.fit !== undefined && typeof s.fit !== 'boolean') throw new Error('저장한 시점 설정이 올바르지 않습니다.');
  if (s.camera !== null) {
    const vector = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 100000);
    if (!s.camera || !vector(s.camera.position) || !vector(s.camera.target) || Math.hypot(...s.camera.position.map((n, i) => n - s.camera!.target[i])) < 1) throw new Error('저장한 카메라가 올바르지 않습니다.');
  }
  return s;
}
