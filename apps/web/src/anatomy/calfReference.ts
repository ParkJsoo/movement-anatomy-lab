import { calfSurfaces } from './surfaceEditions';
import { digestOf, fetchAsset } from './assetFetch';
import { reviewedPack } from './reviewedPacks';
import reference from './calfReference.json';
import { loadManifest, type AnatomyAsset, type Manifest, type MeshData } from './content';
import { sameIdentity, type Study } from './motion';
import { atlasFor } from './structureLinks';

export type Posture = keyof typeof reference.poses;
export type CalfPair = Record<Posture, AnatomyAsset>;

export function decodeCalf(manifest: Manifest, buffer: ArrayBuffer): CalfPair {
  const invalid = '뒤꿈치 들기 시작 자세의 구조와 표면을 확인해 주세요.';
  if (manifest.assetVersion !== reference.source || buffer.byteLength !== reference.bytes ||
      manifest.structures.length !== reference.parts.length) throw Error(invalid);
  const data = new DataView(buffer);
  let offset = 0;
  const standing = new Map<string, MeshData>(), seated = new Map<string, MeshData>();
  const structures = manifest.structures.map(({ id, layer, conceptId, name }, i) => {
    const [expected, vertexCount, indexCount] = reference.parts[i];
    if (expected !== id || typeof vertexCount !== 'number' || typeof indexCount !== 'number') throw Error(invalid);
    // Each structure has two Float32 frames followed by one shared Uint16 index list.
    // A triangle can leave the next frame unaligned, so read with a DataView.
    function positions(count: number) {
      const xyz = Array.from({ length: 3 * count }, (_, j) => data.getFloat32(offset + j * 4, true));
      offset += count * 12;
      if (!xyz.every(Number.isFinite)) throw Error(invalid);
      return xyz;
    }
    const a = positions(vertexCount), b = positions(vertexCount);
    const indices = Array.from({ length: indexCount }, (_, j) => data.getUint16(offset + j * 2, true));
    offset += indexCount * 2;
    if (indices.some(k => k >= vertexCount)) throw Error(invalid);
    standing.set(id, { positions: a, indices });
    seated.set(id, { positions: b, indices });
    return { id, name, conceptId, layer, vertexCount };
  });
  if (offset !== data.byteLength) throw Error(invalid);
  function asset(posture: Posture, meshes: Map<string, MeshData>): AnatomyAsset {
    const { identity, manifestSha256 } = reference.poses[posture];
    return { posture, meshes, manifest: {
      structures, assetVersion: identity.asset + '-start-' + manifestSha256,
      clipVersion: identity.clip, explanationVersion: 'calf-start-1',
    } };
  }
  return { standing: asset('standing', standing), seated: asset('seated', seated) };
}

export async function loadCalf(signal: AbortSignal): Promise<CalfPair> {
  const manifest = await loadManifest(signal);
  try {
    const bytes = await fetchAsset('/anatomy/calf-start.bin', signal, reference.bytes);
    if (await digestOf(bytes, 'sri') !== reference.integrity) throw Error();
    signal.throwIfAborted();
    return decodeCalf(manifest, bytes);
  } catch {
    signal.throwIfAborted();
    throw Error('뒤꿈치 들기의 시작 자세를 불러오지 못했습니다. 파일과 연결을 확인해 주세요.');
  }
}

export function calfLink(study: Study | undefined, posture: Posture, selected: string | null) {
  if (!study || study.id !== 'heel-raise' || !selected) return;
  const source = study.clips[posture === 'standing' ? 0 : 1];
  const expected = reference.poses[posture];
  const surface = calfSurfaces[posture === 'standing' ? 0 : 1];
  const original = reviewedPack(source.manifestSha256, expected.manifestSha256) &&
    sameIdentity(source.identity, expected.identity);
  const fitted = source.manifestSha256 === surface.manifest &&
    sameIdentity(source.identity, { ...expected.identity, clip: surface.clip });
  if ((!original && !fitted) || source.starts[0] !== reference.frame ||
      atlasFor(source, selected) !== selected) return;
  return new URLSearchParams({ study: study.id, variant: source.manifestSha256, structure: selected });
}

export function calfStructure(id: string | null) {
  return id && reference.parts.some(([key]) => key === id) ? id : undefined;
}
