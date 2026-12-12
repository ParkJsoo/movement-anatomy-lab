// @vitest-environment node
import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { loadMotion } from './motion';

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
    resources.set('phase-0.jpg', new Uint8Array(4));
    await expect(clip.loadStill!(0, signal)).rejects.toThrow(/버전/);
  } finally {
    vi.unstubAllGlobals();
  }
});
