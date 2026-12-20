import { assetGroup, assetJson, digestOf, fetchAsset } from './assetFetch';
import reference from './calfReference.json';

export type Layer = 'bones' | 'superficial' | 'deep' | 'tendons';
export type Vec3 = [number, number, number];
export interface Structure {
  id: string; conceptId: string; representationId: string;
  side: 'right';
  name: { ko: string; en: string }; kind: 'bone' | 'muscle' | 'tendon'; layer: Layer;
  mesh: string; sourceSha256: string; sha256: string;
  bounds: [Vec3, Vec3]; vertexCount: number; triangleCount: number;
}
export interface Manifest {
  schemaVersion: number; assetVersion: string;
  source: { url: string; archive: string; sha256: string; release: string; licenseUrl: string; licenseNoticeUrl: string; credit: string };
  coordinates: { units: string; upAxis: string };
  limitations: string[]; structures: Structure[];
}
export interface MeshData { positions: number[]; indices: number[] }
export type Surface = Pick<Structure, 'id' | 'name' | 'conceptId' | 'layer' | 'vertexCount'>;
export interface AnatomyAsset {
  manifest: { assetVersion: string; structures: Surface[]; clipVersion?: string; explanationVersion?: string };
  meshes: Map<string, MeshData>;
  posture?: 'standing' | 'seated';
}
export const LAYERS: Record<Layer, string> = { bones: '뼈', superficial: '표층근', deep: '심층근', tendons: '힘줄' };
export const CLIP_VERSION = 'heel-raise-authoring-1';
export const EXPLANATION_VERSION = 'calf-concepts-1';
export const ASSET_VERSION = 'bp3d-4.0-right-leg-v1';
export const DURATION = 8;
export const PHASES = [
  { id: 'start', name: '시작', start: 0, end: 1, text: '양발 지지·무릎을 편 자세를 제작 조건으로 삼습니다. 오른쪽의 주요 구조만 표시하며 몸통과 반대쪽 다리는 생략합니다.' },
  { id: 'rise', name: '상승', start: 1, end: 3, text: '전족부로 지지하며 뒤꿈치가 올라가는 구간입니다. 종아리의 주요 발바닥굽힘근은 아킬레스건을 통해 종골에 힘을 전달합니다.' },
  { id: 'hold', name: '상단 유지', start: 3, end: 4, text: '자세를 유지하는 동안에도 힘이 필요할 수 있습니다. 화면의 움직임이 멈췄다고 근육이 활동하지 않는다는 뜻은 아닙니다.' },
  { id: 'lower', name: '하강', start: 4, end: 7, text: '뒤꿈치를 천천히 내리는 조건에서 발바닥굽힘근은 하강을 제어하는 데 관여합니다. 내려가는 움직임을 근육의 휴식으로 해석하지 않습니다.' },
  { id: 'end', name: '종료', start: 7, end: 8, text: '시작 자세로 돌아옵니다. 이 제작 시간과 재생 배속은 관찰용이며 개인의 운동 처방이 아닙니다.' },
] as const;
export function phaseAt(time: number) {
  if (!Number.isFinite(time) || time < 0 || time > DURATION) throw new Error('장면 시점이 범위를 벗어났습니다.');
  return PHASES.find(p => time >= p.start && time < p.end) ?? PHASES[PHASES.length - 1];
}
export function liftAt(time: number) {
  phaseAt(time);
  const smooth = (x: number) => x * x * (3 - 2 * x);
  if (time <= 1 || time >= 7) return 0;
  if (time < 3) return smooth((time - 1) / 2);
  if (time <= 4) return 1;
  return 1 - smooth((time - 4) / 3);
}
export const REFERENCES = [
  { label: '비복근의 기시·정지 · University of Washington', url: 'https://www.rad.washington.edu/muscle-atlas/gastrocnemius' },
  { label: '가자미근의 기시·정지 · University of Washington', url: 'https://www.rad.washington.edu/muscle-atlas/soleus' },
  { label: '뒤꿈치 들기와 근섬유 길이 · Kudo et al., 2015', url: 'https://www.jstage.jst.go.jp/article/jpts/27/12/27_jpts-2015-624/_article' },
  { label: '발 관절의 결합 움직임 · Williams et al., 2022', url: 'https://link.springer.com/article/10.1186/s13047-022-00520-z' },
];
export function structureExplanation(structure: Surface) {
  if (['FJ1397', 'FJ1394'].includes(structure.id)) return '비복근은 대퇴골의 무릎 뒤쪽에서 시작해 아킬레스건으로 이어집니다. 무릎과 발목을 모두 가로지르므로 두 관절의 자세가 근육–힘줄 단위의 길이 관계에 영향을 줍니다.';
  if (structure.id === 'FJ1437') return '가자미근은 비복근보다 깊은 층에서 경골·비골에 연결됩니다. 비복근과 달리 무릎 관절을 가로지르지 않으며 아킬레스건을 통해 종골로 이어집니다.';
  if (structure.id === 'FJ1405') return '아킬레스건은 비복근·가자미근에서 종골로 힘을 전달하는 경로입니다. 이 모형으로는 힘줄이 실제로 얼마나 늘어나는지, 안쪽 섬유가 어떻게 움직이는지 알 수 없습니다.';
  if (structure.id === 'FJ3360') return '종골은 뒤꿈치를 이루는 뼈입니다. 뒤쪽의 아킬레스건 연결과 주변 족근골의 관계를 관찰하세요.';
  if (structure.id === 'FJ3385') return '거골은 경골·비골과 발목 관절을 이루는 뼈입니다. 이 장면은 관절 연골·인대·개인별 관절축을 제공하지 않습니다.';
  return '오른쪽 다리에서 이 구조가 어디에 있는지 옆과 뒤에서 살펴보세요. 관절이 맞닿는 면과 근육이 뼈에 붙는 위치는 아직 검수하지 않았습니다.';
}
export async function loadManifest(signal: AbortSignal): Promise<Manifest> {
  const bytes = await fetchAsset('/anatomy/manifest.json', signal, 128 * 1024);
  if (await digestOf(bytes, 'sri') !== reference.manifestIntegrity)
    throw Error('자산 목록의 구조 참조·이름·표면 정보가 등록된 판본과 다릅니다.');
  const manifest = assetJson(bytes) as Manifest;
  if (!manifest || manifest.schemaVersion !== 1 || manifest.assetVersion !== ASSET_VERSION || manifest.coordinates?.units !== 'mm' || manifest.coordinates?.upAxis !== 'Z' || !Array.isArray(manifest.structures) || !manifest.structures.length) throw new Error('지원하지 않는 자산 버전 또는 좌표계입니다.');
  const ids = new Set<string>();
  const positiveInteger = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
  const nonempty = (s: unknown) => typeof s === 'string' && s.trim().length > 0;
  for (const structure of manifest.structures) {
    if (!structure || !/^FJ\d+$/.test(structure.id) || ids.has(structure.id) || structure.mesh !== `meshes/${structure.id}.json` || !Object.hasOwn(LAYERS, structure.layer) || structure.side !== 'right' || !nonempty(structure.name?.ko) || !nonempty(structure.name?.en) || !nonempty(structure.conceptId) || !nonempty(structure.representationId) || !positiveInteger(structure.vertexCount) || !positiveInteger(structure.triangleCount)) throw new Error('구조 참조·이름·표면 정보가 올바르지 않습니다.');
    ids.add(structure.id);
  }
  return manifest;
}

export async function loadAsset(signal: AbortSignal): Promise<AnatomyAsset> {
  const manifest = await loadManifest(signal);
  return assetGroup(signal, async group => {
    const meshes = new Map<string, MeshData>();
    const queue = manifest.structures.values();
    async function readSurfaces() {
      for (const structure of queue) {
        const bytes = await fetchAsset('/anatomy/' + structure.mesh, group, 256 * 1024);
        if (await digestOf(bytes) !== structure.sha256)
          throw Error('자산을 불러오지 못했습니다. 연결과 파일을 확인한 뒤 다시 시도하세요.');
        group.throwIfAborted();
        const data = assetJson(bytes) as MeshData;
        if (!data || !Array.isArray(data.positions) || !Array.isArray(data.indices) || data.positions.length !== structure.vertexCount * 3 || data.indices.length !== structure.triangleCount * 3 || !data.positions.every(Number.isFinite) || !data.indices.every(i => Number.isInteger(i) && i >= 0 && i < structure.vertexCount)) throw new Error(`${structure.name.ko} 자산이 손상되었습니다.`);
        meshes.set(structure.id, data);
      }
    }
    await Promise.all(Array.from({ length: 6 }, readSurfaces));
    return { manifest, meshes };
  });
}
