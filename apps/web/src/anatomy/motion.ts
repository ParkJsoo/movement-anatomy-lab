import { assetGroup, assetJson, digestOf, fetchAsset } from './assetFetch';
import { LAYERS, type Vec3 } from './content';
import { LESSONS, type LessonLink } from './physiology';
import { validBodyAreas, type BodyAreaId } from './bodyAreas';
import { readBone, rigidLayout, type BonePose } from './rigidMotion';

export type Bounds = [Vec3, Vec3];
export function mergeBounds(a: Bounds, b: Bounds): Bounds {
  return [a[0].map((n, i) => Math.min(n, b[0][i])) as Vec3, a[1].map((n, i) => Math.max(n, b[1][i])) as Vec3];
}

export interface MotionIdentity { clip: string; asset: string; explanation: string }
export interface ClipGuide {
  observation: string;
  phases: { label: string; explanation: string; observations?: Record<string, string>; demand?: string }[];
}
export interface MotionSource {
  guide?: ClipGuide;
  atlasIndex?: { manifestSha256: string; links: Record<string,string> };
  manifest: string; manifestSha256: string; identity: MotionIdentity; label: string; condition: string; starts: number[];
}
export interface MotionAttribution { credit: string; source: string; license: string; licenseUrl: string; changes: string }
export interface StructureNote {
  structureId: string; anatomy: string; observation: string;
  reference: { label: string; url: string };
}
const studyViews = ['front','back','side','above','oblique'] as const;
export type StudyView = typeof studyViews[number];
export interface Study {
  initialView?: StudyView;
  comparison?: { lookFor: string; limitation: string };
  initialStructure?: string;
  catalogSha256?: string;
  id: string; label: string; region: string; observation: string;
  bodyAreas?: BodyAreaId[];
  focusStructures?: string[];
  frameStructures?: string[];
  phases: { label: string; explanation: string; lessons?: LessonLink[]; structureNotes?: StructureNote[] }[];
  clips: [MotionSource, MotionSource];
  attributions: MotionAttribution[];
}
export const MOTION_LAYERS = { ...LAYERS, ligaments: '인대', discs: '척추사이원반', cartilage: '연골' };
export type MotionLayer = keyof typeof MOTION_LAYERS;
export interface MotionStructure {
  id: string; name: string; layer: MotionLayer; bounds: Bounds; count: number; indices: number[];
}
export interface MotionClip {
  identity: MotionIdentity; frameCount: number; fps: number; structures: MotionStructure[];
  bounds: Bounds;
  // Direct control caches keep structure metadata after releasing the motion buffer.
  bonePoses?: ReadonlyMap<string, BonePose>;
  supportReference?: [Vec3, Vec3];
  loadStill?: (phase: number, signal: AbortSignal) => Promise<Blob>;
  writeWorldPositions: (id: string, frame: number, output: Float32Array) => void;
}
export type ClipPair = [MotionClip, MotionClip];
// Keep catalog indices even when a link opens only the second condition.
export type LoadedClips = [MotionClip] | [undefined, MotionClip] | ClipPair;

export function hasPair(clips: LoadedClips): clips is ClipPair {
  return !!clips[0] && !!clips[1];
}

export function clipAt(clips: LoadedClips, index: number) {
  const clip = clips[index];
  if (!clip) throw new Error('요청한 운동 조건을 아직 불러오지 못했습니다.');
  return clip;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const positiveInt = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const hash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const webLink = (value: unknown): value is string => {
  if (!isText(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
};
const identity = (value: unknown): value is MotionIdentity => isRecord(value) &&
  isText(value.clip) && isText(value.asset) && isText(value.explanation);
function validLessons(value: unknown) {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  for (const link of value) {
    if (!isRecord(link) || !isText(link.id) || !Object.hasOwn(LESSONS, link.id) || !isText(link.prompt) || ids.has(link.id))
      return false;
    ids.add(link.id);
  }
  return true;
}

function validStructureNotes(value: unknown) {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  const seen = new Set<string>();
  for (const note of value) {
    if (!isRecord(note) || !isText(note.structureId) || seen.has(note.structureId) ||
        !isText(note.anatomy) || !isText(note.observation) ||
        !isRecord(note.reference) || !isText(note.reference.label) || !webLink(note.reference.url))
      return false;
    seen.add(note.structureId);
  }
  return true;
}

function validGuide(value: unknown, phases: Study['phases']) {
  if (value === undefined) return true;
  if (!isRecord(value) || !isText(value.observation) || !Array.isArray(value.phases) ||
      value.phases.length !== phases.length) return false;
  return value.phases.every((entry, index) => {
    const phase = phases[index];
    if (!isRecord(entry) || entry.label !== phase.label || !isText(entry.explanation)) return false;
    if (entry.demand !== undefined && (!isText(entry.demand) || !phase.lessons?.some(link => link.id === 'demand')))
      return false;
    return entry.observations === undefined || (isRecord(entry.observations) &&
      Object.entries(entry.observations).every(([id, text]) =>
        isText(text) && phase.structureNotes?.some(note => note.structureId === id)));
  });
}

export function assertStudyStructureNotes(study: Study, clips: LoadedClips) {
  const required = [...(study.focusStructures ?? []), ...(study.frameStructures ?? [])];
  if (study.initialStructure) required.push(study.initialStructure);
  clips.forEach((clip, index) => {
    if (!clip) return;
    const ids = new Set(clip.structures.map(s => s.id));
    if (required.some(id => !ids.has(id)))
      throw new Error('확대할 구조가 두 운동 장면에 모두 있어야 합니다.');
    if (study.clips[index].guide?.phases.some(p => Object.keys(p.observations ?? {}).some(id => !ids.has(id))))
      throw new Error('조건별 설명이 해당 장면에 없는 구조를 가리킵니다.');
  });
  // A shared note may refer to a surface unique to the other clip.
  if (!hasPair(clips)) return;
  const layers = new Map(clips[0].structures.map(s => [s.id, s.layer]));
  if (clips[1].structures.some(s => layers.has(s.id) && layers.get(s.id) !== s.layer))
    throw new Error('두 장면에서 같은 구조의 표시층이 다릅니다.');
  if (!study.phases.some(phase => phase.structureNotes?.length)) return;
  const ids = new Set(clips.flatMap(clip => clip.structures.map(structure => structure.id)));
  for (const phase of study.phases) {
    if (phase.structureNotes?.some(note => !ids.has(note.structureId)))
      throw new Error('운동 단계의 설명이 장면에 없는 구조를 가리킵니다.');
  }
}
export const sameIdentity = (a: MotionIdentity, b: MotionIdentity) =>
  a.clip === b.clip && a.asset === b.asset && a.explanation === b.explanation;

const maxMeshBytes = 96 * 1024 * 1024;
// 121 frames × 80,213 vertices × 3 Float32 coordinates in the trunk study.
const maxPackBytes = 112 * 1024 * 1024;
const layoutPrefix = 'structure order of mesh.json, then frame, vertex, XYZ; ';
const integerLayout = layoutPrefix + 'signed Int16 little-endian';
const floatLayout = layoutPrefix + 'Float32 little-endian';
// Keep floating-point samples within the original unscaled Int16 coordinate envelope.
const maxCoordinateMm = 32768;

function checkCatalogUrl(url: URL) {
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || /[?#]/.test(url.href))
    throw new Error('운동 목록의 주소를 확인해 주세요.');
}

function packUrl(base: URL, file: string): URL {
  checkCatalogUrl(base);
  // Match the authoring tool's relative paths. Validate before URL
  // normalization so dot segments, escapes and alternate separators fail.
  if (file.split('/').some(part => !/^[\p{L}\p{N}_.-]+$/u.test(part) || part === '.' || part === '..'))
    throw new Error('클립은 카탈로그 폴더 안의 상대 경로로 지정해야 합니다.');
  return new URL(file, base);
}

export function parseCatalog(value: unknown): Study[] {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.studies) || !value.studies.length)
    throw new Error('지원하지 않는 운동 목록입니다.');
  const ids = new Set<string>();
  for (const study of value.studies) {
    if (!isRecord(study) || !isText(study.id) || ids.has(study.id) ||
      (study.initialStructure !== undefined && !isText(study.initialStructure)) ||
      (study.comparison !== undefined && (!isRecord(study.comparison) ||
        !isText(study.comparison.lookFor) || !isText(study.comparison.limitation))) ||
      (study.initialView !== undefined && !studyViews.some(view => view === study.initialView)) ||
      !isText(study.label) || !isText(study.region) || !isText(study.observation) || !validBodyAreas(study.bodyAreas) ||
      [study.frameStructures, study.focusStructures].some(ids => ids !== undefined &&
        (!Array.isArray(ids) || !ids.length || !ids.every(isText) || new Set(ids).size !== ids.length)) ||
      !Array.isArray(study.phases) || !study.phases.length || !study.phases.every(
        phase => isRecord(phase) && isText(phase.label) && isText(phase.explanation) &&
          validLessons(phase.lessons) && validStructureNotes(phase.structureNotes)) ||
      !Array.isArray(study.clips) || study.clips.length !== 2 ||
      !Array.isArray(study.attributions) || !study.attributions.length || !study.attributions.every(
        entry => isRecord(entry) && isText(entry.credit) && webLink(entry.source) &&
          isText(entry.license) && webLink(entry.licenseUrl) && isText(entry.changes)))
      throw new Error('운동·단계·비교 정보가 올바르지 않습니다.');
    for (const clip of study.clips) {
      const starts = isRecord(clip) ? clip.starts : null;
      if (!isRecord(clip) || !isText(clip.manifest) || !hash(clip.manifestSha256) || !identity(clip.identity) ||
        !validGuide(clip.guide, study.phases) || !isText(clip.label) || !isText(clip.condition) || !Array.isArray(starts) ||
        starts.length !== study.phases.length || starts[0] !== 0 ||
        !starts.slice(1).every((start, index) => positiveInt(start) && start > starts[index]))
        throw new Error('클립의 비교 조건 또는 단계 시점이 올바르지 않습니다.');
    }
    if (study.clips[0].identity.clip === study.clips[1].identity.clip)
      throw new Error('비교하려면 서로 다른 두 클립이 필요합니다.');
    ids.add(study.id);
  }
  return value.studies as Study[];
}

// Read the optional inventory only for a saved edition missing from the
// current catalog. URLs from localStorage and query strings are never used.
// Keep the previous eight catalogs and the immediately preceding surface edition.
// Saved scenes may refer to any of them. Never recurse into a nested archive.
const maxArchivedCatalogs = 9;

export function archiveCatalogs(value: unknown, base: URL) {
  if (value === undefined) return [];
  const paths = new Set([base.pathname]);
  const hashes = new Set<string>();
  if (!Array.isArray(value) || value.length > maxArchivedCatalogs) throw Error('보관 목록 정보가 올바르지 않습니다.');
  return value.map(item => {
    if (!isRecord(item) || !isText(item.catalog) || !/^[a-zA-Z0-9_-]+\.json$/.test(item.catalog) || !hash(item.sha256))
      throw Error('보관 목록의 파일명이나 검증 정보가 올바르지 않습니다.');
    const url = packUrl(base, item.catalog);
    if (paths.has(url.pathname) || hashes.has(item.sha256)) throw Error('보관 목록 정보가 중복되었습니다.');
    paths.add(url.pathname);
    hashes.add(item.sha256);
    return { url, sha256: item.sha256 };
  });
}

export async function loadCatalog(url: URL, signal: AbortSignal, expected?: string) {
  checkCatalogUrl(url);
  const data = await fetchAsset(url, signal, 2 * 1024 * 1024);
  const catalogSha256 = expected || import.meta.env.VITE_SCENE_MODEL === '1' ? await digestOf(data) : undefined;
  if (expected && catalogSha256 !== expected) throw Error(__DEMO__ ? '운동 목록의 판본을 확인할 수 없습니다.' : '보관 목록의 판본을 확인할 수 없습니다.');
  signal.throwIfAborted();
  const value = assetJson(data);
  const studies = parseCatalog(value);
  return {
    studies: catalogSha256 ? studies.map(study => ({ ...study, catalogSha256 })) : studies,
    archives: !expected && isRecord(value) ? value.archives : undefined,
  };
}

// Fixed heel and forefoot landmarks in unscaled source millimetres.
function supportReference(value: unknown): MotionClip['supportReference'] {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length !== 2 ||
      !value.every(p => Array.isArray(p) && p.length === 3 &&
        p.every(v => typeof v === 'number' && Math.abs(v) <= maxCoordinateMm)) ||
      value[0][2] !== value[1][2] || (value[0][0] === value[1][0] && value[0][1] === value[1][1]))
    throw new Error('발 지지 기준점이 올바르지 않습니다.');
  const world = ([x, y, z]: number[]): Vec3 => [x, z, -y];
  return [world(value[0]), world(value[1])];
}

export function decodeMotion(source: MotionSource, manifest: unknown, topology: unknown, buffer: ArrayBuffer): MotionClip {
  if (!isRecord(manifest) ||
    !identity(manifest.identity) || !sameIdentity(source.identity, manifest.identity) ||
    !positiveInt(manifest.frameCount) || manifest.frameCount < 2 || !positiveInt(manifest.fps) ||
    !positiveInt(manifest.coordinateScale) || source.starts.at(-1)! >= manifest.frameCount ||
    !Array.isArray(topology) || !topology.length || buffer.byteLength > maxPackBytes)
    throw new Error('클립의 버전·좌표·단계 정보가 올바르지 않습니다.');
  const { identity: version, frameCount, fps, coordinateScale } = manifest;
  const reference = supportReference(manifest.supportReferenceMm);
  const quantized = manifest.schemaVersion === 1 && manifest.layout === integerLayout;
  const rigid = manifest.schemaVersion === 3 && manifest.layout === rigidLayout &&
    coordinateScale === 1 && hash(manifest.sourceManifestSha256);
  const precise = rigid || (manifest.schemaVersion === 2 && manifest.layout === floatLayout && coordinateScale === 1);
  if (!quantized && !precise) throw new Error('지원하지 않는 클립 좌표 형식입니다.');
  const data = new DataView(buffer);
  const stride = precise ? Float32Array.BYTES_PER_ELEMENT : Int16Array.BYTES_PER_ELEMENT;
  const read = precise
    ? (offset: number) => data.getFloat32(offset, true)
    : (offset: number) => data.getInt16(offset, true) / coordinateScale;
  const offsets = new Map<string, { offset: number; components: number; transform?: (frame: number, output: Float32Array) => void }>();
  let bytes = 0;
  let expanded = 0;
  const bonePoses = new Map<string, BonePose>();
  const structures: MotionStructure[] = topology.map(structure => {
    if (!isRecord(structure) || !isText(structure.id) || offsets.has(structure.id) ||
      !isText(structure.name) || !positiveInt(structure.count) ||
      !isText(structure.sourceLayer) || !Object.hasOwn(MOTION_LAYERS, structure.sourceLayer) ||
      !Array.isArray(structure.idx) || !structure.idx.length || structure.idx.length % 3 !== 0)
      throw new Error('클립의 구조 정보가 올바르지 않습니다.');
    const count = structure.count;
    if (!structure.idx.every(index => Number.isInteger(index) && index >= 0 && index < count))
      throw new Error('클립의 표면 인덱스가 올바르지 않습니다.');
    const components = count * 3;
    const isBone = rigid && structure.sourceLayer === 'bones';
    const offset = bytes;
    expanded += components * frameCount * stride;
    bytes += isBone ? (components + frameCount * 7) * stride : components * frameCount * stride;
    // Bound validation work even when a tiny transform stream claims a huge trajectory.
    if (bytes > buffer.byteLength || expanded > maxPackBytes) throw new Error('클립의 프레임 데이터 길이가 맞지 않습니다.');
    const surface = { id: structure.id, name: structure.name, layer: structure.sourceLayer as MotionLayer, count, indices: structure.idx };
    if (isBone) {
      const bone = readBone(data, offset, components, frameCount, maxCoordinateMm);
      offsets.set(structure.id, { offset, components, transform: bone.transform });
      bonePoses.set(structure.id, bone.pose);
      return { ...surface, bounds: bone.bounds };
    }
    offsets.set(structure.id, { offset, components });
    // All samples, including the ends of the range of motion, contribute
    // to the shared framing. Do this in the existing coordinate check.
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let pos = offset; pos < bytes; pos += 3 * stride) {
      const x = read(pos);
      const y = read(pos + 2 * stride);
      const z = -read(pos + stride);
      if (precise && !(Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= maxCoordinateMm))
        throw new Error('클립의 좌표가 유효 범위를 벗어났습니다.');
      min[0] = Math.min(min[0], x); max[0] = Math.max(max[0], x);
      min[1] = Math.min(min[1], y); max[1] = Math.max(max[1], y);
      min[2] = Math.min(min[2], z); max[2] = Math.max(max[2], z);
    }
    const bounds: Bounds = [min,max];
    return { ...surface, bounds };
  });
  if (bytes !== buffer.byteLength) throw new Error('클립의 프레임 데이터 길이가 맞지 않습니다.');
  // Keep camera framing tied to anatomy even for a misplaced reference plane.
  return {
    ...(rigid ? { bonePoses } : {}),
    identity: version, frameCount, fps, structures, bounds: structures.map(s => s.bounds).reduce(mergeBounds), supportReference: reference,
    writeWorldPositions(id, frame, output) {
      const record = offsets.get(id);
      if (!record || !Number.isInteger(frame) || frame < 0 || frame >= frameCount || output.length !== record.components)
        throw new Error('해당 구조나 프레임을 열 수 없습니다.');
      if (record.transform) return record.transform(frame, output);
      const start = record.offset + frame * record.components * stride;
      for (let i = 0; i < output.length; i += 3) {
        const position = start + i * stride;
        output[i] = read(position);
        output[i + 1] = read(position + 2 * stride);
        output[i + 2] = -read(position + stride);
      }
    },
  };
}

async function openPack(source: MotionSource, catalogUrl: URL, signal: AbortSignal) {
  const url = packUrl(catalogUrl, source.manifest);
  const manifestData = await fetchAsset(url, signal, 1024 * 1024);
  if (await digestOf(manifestData) !== source.manifestSha256)
    throw new Error('클립 목록에 고정된 파일 목록과 다릅니다.');
  signal.throwIfAborted();
  const manifest = assetJson(manifestData);
  if (!isRecord(manifest) || !identity(manifest.identity) || !sameIdentity(source.identity, manifest.identity))
    throw new Error('목록에 고정된 클립 버전을 찾을 수 없습니다.');
  if (!isRecord(manifest.files)) throw new Error('클립의 파일 검증 정보가 없습니다.');
  const files = manifest.files;
  async function verifiedFile(file: string, limit: number, requestSignal: AbortSignal) {
    const entry = files[file];
    if (!isRecord(entry) || !hash(entry.sha256) || !positiveInt(entry.bytes) || entry.bytes > limit)
      throw new Error('클립의 파일 검증 정보가 올바르지 않습니다.');
    const data = await fetchAsset(packUrl(url, file), requestSignal, entry.bytes, 180_000);
    if (data.byteLength !== entry.bytes || await digestOf(data) !== entry.sha256)
      throw new Error('클립 파일이 등록된 버전과 다릅니다.');
    requestSignal.throwIfAborted();
    return data;
  }
  return { manifest, files, verifiedFile };
}

export async function loadPreview(source: MotionSource, catalogUrl: URL, signal: AbortSignal) {
  const { files, verifiedFile } = await openPack(source, catalogUrl, signal);
  const middle = 'phase-' + Math.floor(source.starts.length / 2) + '.jpg';
  const name = Object.hasOwn(files, middle) ? middle : 'phase-0.jpg';
  if (!Object.hasOwn(files, name)) return null;
  const data = await verifiedFile(name, 2 * 1024 * 1024, signal);
  return new Blob([data], { type: 'image/jpeg' });
}

export async function loadStudyClips(study: Study, url: URL, signal: AbortSignal, target: 0 | 1 | 'both') {
  const load = (index: 0 | 1, request = signal) => loadMotion(study.clips[index], url, request);
  const clips: LoadedClips = target === 'both' ? await assetGroup(signal, group => Promise.all([load(0, group), load(1, group)]))
    : target === 0 ? [await load(0)] : [undefined, await load(1)];
  signal.throwIfAborted();
  assertStudyStructureNotes(study, clips);
  return clips;
}

export async function loadMotion(source: MotionSource, catalogUrl: URL, signal: AbortSignal): Promise<MotionClip> {
  const { manifest, files, verifiedFile } = await openPack(source, catalogUrl, signal);
  const [mesh, samples] = await assetGroup(signal, group => Promise.all([
    verifiedFile('mesh.json', maxMeshBytes, group),
    verifiedFile('motion.bin', maxPackBytes, group),
  ]));
  signal.throwIfAborted();
  const clip = decodeMotion(source, manifest, assetJson(mesh), samples);
  if (Object.hasOwn(files, 'phase-0.jpg')) {
    clip.loadStill = async (phase, requestSignal) => {
      if (!Number.isInteger(phase) || phase < 0 || phase >= source.starts.length) throw new Error('없는 단계입니다.');
      const data = await verifiedFile(`phase-${phase}.jpg`, 2 * 1024 * 1024, requestSignal);
      return new Blob([data], { type: 'image/jpeg' });
    };
  }
  return clip;
}

export function phaseForFrame(starts: number[], frame: number) {
  for (let phase = starts.length - 1; phase > 0; phase--) {
    if (starts[phase] <= frame) return phase;
  }
  return 0;
}

export function matchingFrame(from: number[], fromCount: number, to: number[], toCount: number, frame: number) {
  const phase = phaseForFrame(from, frame);
  const fromEnd = (from[phase + 1] ?? fromCount) - 1;
  const toEnd = (to[phase + 1] ?? toCount) - 1;
  const fraction = fromEnd === from[phase] ? 0 : (frame - from[phase]) / (fromEnd - from[phase]);
  return Math.round(to[phase] + fraction * (toEnd - to[phase]));
}
