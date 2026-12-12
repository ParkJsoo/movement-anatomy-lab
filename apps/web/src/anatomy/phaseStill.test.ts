// @vitest-environment node
import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { loadPreview, loadMotion } from './motion';

it('정적 단계 그림은 필요할 때만 읽고 손상되거나 등록되지 않은 그림은 거부한다', async () => {
  const encoder = new TextEncoder();
  const identity = { clip: 'motion', asset: 'example', explanation: 'notes' };
  const mesh = encoder.encode(JSON.stringify([{ id: 'A', name: '뼈', sourceLayer: 'bones', count: 3, idx: [0, 1, 2] }]));
  const motion = new Uint8Array(2 * 3 * 3 * 2);
  const still = new Uint8Array([255, 216, 255, 217]);
  const entry = (data: Uint8Array) => ({ bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') });
  const files = { 'mesh.json': entry(mesh), 'motion.bin': entry(motion) };
  const manifest = (include: boolean) => encoder.encode(JSON.stringify({
    identity, schemaVersion: 1, frameCount: 2, fps: 24, coordinateScale: 2,
    layout: 'structure order of mesh.json, then frame, vertex, XYZ; signed Int16 little-endian',
    files: include ? { ...files, 'phase-0.jpg': entry(still) } : files,
  }));
  const resources = new Map([['mesh.json', mesh], ['motion.bin', motion], ['phase-0.jpg', still]]);
  const get = vi.fn(async (url: URL) => new Response(resources.get(url.pathname.slice(1))));
  vi.stubGlobal('fetch', get);
  const open = (include: boolean) => {
    const data = manifest(include);
    resources.set('manifest.json', data);
    return loadMotion({ identity, manifest: 'manifest.json', manifestSha256: entry(data).sha256,
      label: '클립', condition: '시작', starts: [0, 1] }, new URL('http://localhost/catalog.json'), new AbortController().signal);
  };
  try {
    expect((await open(false)).loadStill).toBeUndefined();
    const clip = await open(true);
    expect(get).toHaveBeenCalledTimes(6);
    const signal = new AbortController().signal;
    await expect(clip.loadStill!(1, signal)).rejects.toThrow(/검증/);
    await expect(clip.loadStill!(2, signal)).rejects.toThrow(/단계/);
    expect(get).toHaveBeenCalledTimes(6);
    expect((await clip.loadStill!(0, signal)).type).toBe('image/jpeg');
    const preview = () => loadPreview({ identity, manifest: 'manifest.json', manifestSha256: entry(manifest(true)).sha256,
      label: '클립', condition: '시작', starts: [0, 1] }, new URL('http://localhost/catalog.json'), signal);
    get.mockClear();
    expect((await preview())?.type).toBe('image/jpeg');
    expect(get.mock.calls.map(([url]) => url.pathname)).toEqual(['/manifest.json','/phase-0.jpg']);
    resources.set('phase-0.jpg', new Uint8Array(4));
    await expect(preview()).rejects.toThrow(/버전/);
    await expect(clip.loadStill!(0, signal)).rejects.toThrow(/버전/);
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each([
  ['mesh.json', 96, false],
  ['motion.bin', 96, true],
  ['motion.bin', 112, false],
] as const)('%s의 신고 용량이 %i MiB를 1바이트 넘을 때 다운로드 여부를 확인한다', async (file, mib, allowed) => {
  const identity = { clip: 'motion', asset: 'example', explanation: 'notes' };
  const empty = { bytes: 1, sha256: createHash('sha256').update(new Uint8Array(1)).digest('hex') };
  const files = { 'mesh.json': empty, 'motion.bin': empty, [file]: { ...empty, bytes: mib * 1024 * 1024 + 1 } };
  const manifest = JSON.stringify({ identity, files });
  const get = vi.fn(async (url: URL) => new Response(url.pathname === '/manifest.json' ? manifest : new Uint8Array(1)));
  vi.stubGlobal('fetch', get);
  try {
    const load = loadMotion({ identity, manifest: 'manifest.json',
      manifestSha256: createHash('sha256').update(manifest).digest('hex'),
      label: '클립', condition: '시작', starts: [0, 1] }, new URL('http://localhost/catalog.json'), new AbortController().signal);
    // A permitted request still fails integrity checking because its response is only one byte.
    await expect(load).rejects.toThrow(allowed ? /등록된 버전/ : /파일 검증 정보/);
    expect(get.mock.calls.some(([url]) => url.pathname === '/' + file)).toBe(allowed);
  } finally {
    vi.unstubAllGlobals();
  }
});
