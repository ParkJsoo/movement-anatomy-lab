import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { calfLink, decodeCalf } from './calfReference';
import reference from './calfReference.json';
import { validateScene } from './scene';
import type { Manifest } from './content';
import type { Study } from './motion';

const source: Manifest = JSON.parse(readFileSync('public/anatomy/manifest.json', 'utf8'));
const bytes = readFileSync('public/anatomy/calf-start.bin');
const buffer = Uint8Array.from(bytes).buffer;

it('두 시작 자세의 전체 좌표와 공통 삼각형을 제작 판본에 대조한다', () => {
  expect(reference.manifestIntegrity).toBe('sha256-' + createHash('sha256').update(readFileSync('public/anatomy/manifest.json')).digest('base64'));
  expect(reference.integrity).toBe('sha256-' + createHash('sha256').update(bytes).digest('base64'));
  const pair = decodeCalf(source, buffer);
  for (const posture of ['standing', 'seated'] as const) {
    const { meshes, manifest } = pair[posture];
    expect(meshes.size).toBe(34);
    expect([...meshes.keys()]).toEqual(source.structures.map(s => s.id));
    const digest = createHash('sha256');
    for (const { id, vertexCount } of manifest.structures) {
      const mesh = meshes.get(id)!;
      expect(mesh.positions.length).toBe(3 * vertexCount);
      expect(mesh.indices).toBe(pair.standing.meshes.get(id)!.indices);
      digest.update(new Float32Array(mesh.positions));
      digest.update(new Uint16Array(mesh.indices));
    }
    // Hash the decoded frame separately for each source, in structure order.
    expect(digest.digest('hex')).toBe(posture === 'standing'
      ? 'afea211923e867dec4f1f9af2fb55dd63a706a9c48da7f6beff36afe7b57d667' : '196bb0aa5133b95f585715a2863b7f235e81b0dff9883f7adea7350728642df2');
  }
});

it('구조 순서와 파일 길이, 좌표 수치, 면 인덱스를 확인한다', () => {
  expect(() => decodeCalf({ ...source, structures: [...source.structures].reverse() }, buffer)).toThrow();
  expect(() => decodeCalf(source, buffer.slice(0, -1))).toThrow();
  const bad = buffer.slice(0);
  new DataView(bad).setFloat32(0, NaN, true);
  expect(() => decodeCalf(source, bad)).toThrow();
  const index = buffer.slice(0);
  new DataView(index).setUint16(index.byteLength - 2, 65535, true);
  expect(() => decodeCalf(source, index)).toThrow();
});

it('시작 장면은 자세와 자산·클립·설명 판본이 함께 일치해야 복원된다', () => {
  const { standing, seated } = decodeCalf(source, buffer);
  const { assetVersion, clipVersion, explanationVersion } = seated.manifest;
  const state = { schemaVersion: 1, assetVersion, clipVersion, explanationVersion, selected: 'FJ1405',
    isolated: true, preview: false, layers: ['tendons'], time: 0, phase: 'start', camera: null };
  expect(() => validateScene({ ...state, fit: 'true' }, seated.manifest)).toThrow();
  expect(validateScene(state, seated.manifest)).toEqual(state);
  expect(() => validateScene(state, standing.manifest)).toThrow(/버전/);
  for (const field of ['assetVersion', 'clipVersion', 'explanationVersion'])
    expect(() => validateScene({ ...state, [field]: 'old' }, seated.manifest)).toThrow(/버전/);
});

it('연결한 운동의 조건과 구조가 일치할 때만 선택한 시작 자세를 연다', () => {
  const clips = Object.values(reference.poses).map(p => ({ ...p, manifest: 'example/manifest.json', label: '시작', condition: '시작', starts: [0,1,48,65,120],
    atlasIndex: { manifestSha256: p.manifestSha256, links: { FJ1405: 'FJ1405' } } }));
  const study: Study = { id: 'heel-raise', clips: [clips[0], clips[1]], label: '뒤꿈치 들기',
    region: '종아리', observation: '', phases: [], attributions: [] };
  expect(calfLink(study, 'seated', 'FJ1405')?.get('variant')).toBe(clips[1].manifestSha256);
  expect(calfLink(study, 'standing', 'FJ1405')?.get('variant')).toBe(clips[0].manifestSha256);
  expect(calfLink(study, 'standing', 'FJ1437')).toBeUndefined();
  for (const patch of [{ manifestSha256: 'other' }, { identity: clips[0].identity }, { starts: [1] }, { atlasIndex: undefined }]) {
    const changed: Study = { ...study, clips: [study.clips[0], { ...study.clips[1], ...patch }] };
    expect(calfLink(changed, 'seated', 'FJ1405')).toBeUndefined();
  }
});
