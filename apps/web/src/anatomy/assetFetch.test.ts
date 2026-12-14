// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assetJson, fetchAsset } from './assetFetch';
import { loadAsset } from './content';
import { loadCalf } from './calfReference';
import { loadCatalog, loadPreview } from './motion';

const signal = new AbortController().signal;
const catalog = new URL('https://example.org/data/catalog.json');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('자산 수신 한도', () => {
  it('크기 헤더가 없는 여러 조각을 합치고 상한과 같은 크기를 허용한다', async () => {
    const bytes = new Uint8Array(100_000).fill(2);
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, 4));
        controller.enqueue(bytes.slice(4));
        controller.close();
      },
    });
    const fetch = vi.fn(async () => new Response(stream));
    vi.stubGlobal('fetch', fetch);
    const result = await fetchAsset(catalog, signal, bytes.length);
    expect(result.byteLength).toBe(bytes.length);
    expect(new Uint8Array(result).every(n => n === 2)).toBe(true);
    expect(stream.locked).toBe(false);
    expect(fetch).toHaveBeenCalledWith(catalog, expect.objectContaining({
      credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    }));
  });

  it.each([undefined, '1', '6'])('응답 크기 헤더가 %s여도 한도를 넘는 순간 수신을 중단한다', async length => {
    const cancel = vi.fn();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(4));
        controller.enqueue(new Uint8Array(1));
      },
      cancel,
    });
    const headers = new Headers();
    if (length) headers.set('Content-Length', length);
    vi.stubGlobal('fetch', async () => new Response(stream, { headers }));
    await expect(fetchAsset(catalog, signal, 4)).rejects.toThrow(/크기/);
    expect(cancel).toHaveBeenCalledOnce();
    expect(stream.locked).toBe(false);
  });

  it('응답 헤더 후 본문이 멈춰도 제한 시간이 지나면 중단하고 다시 요청할 수 있다', async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(new ReadableStream({ cancel })))
      .mockResolvedValueOnce(new Response('ok'));
    vi.stubGlobal('fetch', fetch);
    const timeout = expect(fetchAsset(catalog, signal, 16, 50)).rejects.toThrow(/시간/);
    await vi.advanceTimersByTimeAsync(50);
    await timeout;
    expect(cancel).toHaveBeenCalledOnce();
    expect(signal.aborted).toBe(false);
    expect((await fetchAsset(catalog, signal, 16, 50)).byteLength).toBe(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('취소를 본문 스트림에 전달하고 이미 취소된 요청은 시작하지 않는다', async () => {
    const controller = new AbortController();
    const cancel = vi.fn();
    const fetch = vi.fn(async () => new Response(new ReadableStream({ cancel })));
    vi.stubGlobal('fetch', fetch);
    const load = fetchAsset(catalog, controller.signal, 16);
    await Promise.resolve();
    controller.abort();
    await expect(load).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancel).toHaveBeenCalledOnce();
    await expect(fetchAsset(catalog, controller.signal, 16)).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('취소 직후 한발 늦게 도착한 응답도 처리하지 않는다', async () => {
    const controller = new AbortController();
    const cancel = vi.fn();
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream({ cancel })));
    const pending = fetchAsset(catalog, controller.signal, 16);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('응답 오류와 파싱 오류에 원문을 노출하지 않는다', async () => {
    vi.stubGlobal('fetch', async () => { throw new Error('sample fragment'); });
    await expect(fetchAsset(catalog, signal, 16)).rejects.toThrow(/^자산을 불러오지 못했습니다\. 연결과 파일을 확인한 뒤 다시 시도하세요\.$/);
    expect(() => assetJson(new TextEncoder().encode('sample fragment').buffer)).toThrow(/^자산 파일의 형식을 확인할 수 없습니다\.$/);
  });
});

describe('운동 목록과 클립 공급 범위', () => {
  it('주소에 쿼리·조각이 있거나 폴더 밖을 가리키는 매니페스트이면 요청하지 않는다', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const suffix of ['?v=1', '#section'])
      await expect(loadCatalog(new URL(catalog.href + suffix), signal)).rejects.toThrow(/주소/);
    for (const manifest of ['../a.json', '/outside/a.json', '//example.org/a.json', 'https://example.org/data/a.json',
      'clip/../../a.json', 'clip\\a.json', 'clip%2fa.json', '%2e%2e/a.json', 'clip.json?a', 'clip.json#b']) {
      await expect(loadPreview({
        manifest, manifestSha256: '0'.repeat(64), label: '조건', starts: [0], condition: '시작',
        identity: { asset: 'model', clip: 'a', explanation: 'notes' },
      }, catalog, signal)).rejects.toThrow(/상대 경로/);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('목록과 매니페스트의 크기를 다운로드 전에 확인한다', async () => {
    vi.stubGlobal('fetch', async () => new Response('[]', { headers: { 'Content-Length': String(2 * 1024 * 1024 + 1) } }));
    await expect(loadCatalog(catalog, signal)).rejects.toThrow(/크기/);
    vi.stubGlobal('fetch', async () => new Response('[]', { headers: { 'Content-Length': String(1024 * 1024 + 1) } }));
    await expect(loadPreview({
      manifest: 'catalog-clips/0-0/motion-manifest.json', manifestSha256: '0'.repeat(64),
      label: '조건', starts: [0], condition: '시작', identity: { asset: 'model', clip: 'a', explanation: 'notes' },
    }, catalog, signal)).rejects.toThrow(/크기/);
  });
});

describe('정적 자산 검증', () => {
  it('저장소의 하지 표면과 종아리 좌표를 고정한 판본으로 열고 손상은 거부한다', async () => {
    let corrupt = '';
    vi.stubGlobal('fetch', async (path: string) => {
      const data = readFileSync('public' + path);
      if (path === corrupt) data[data.length - 1] ^= 1;
      return new Response(new Uint8Array(data));
    });
    expect((await loadAsset(signal)).meshes.size).toBe(34);
    expect((await loadCalf(signal)).standing.meshes.size).toBe(34);
    corrupt = '/anatomy/meshes/FJ1405.json';
    await expect(loadAsset(signal)).rejects.toThrow(/연결과 파일/);
    corrupt = '/anatomy/calf-start.bin';
    await expect(loadCalf(signal)).rejects.toThrow(/시작 자세/);
    corrupt = '/anatomy/manifest.json';
    await expect(loadAsset(signal)).rejects.toThrow(/자산 목록/);
  });

  it('동시 요청 수를 제한하고 표면 하나가 실패하면 나머지 전송을 취소한다', async () => {
    const cancel = vi.fn();
    let first = true;
    const fetch = vi.fn(async (path: string) => {
      if (path === '/anatomy/manifest.json') return new Response(new Uint8Array(readFileSync('public' + path)));
      if (first) {
        first = false;
        return new Response(null, { status: 404 });
      }
      return new Response(new ReadableStream({ cancel }));
    });
    vi.stubGlobal('fetch', fetch);
    await expect(loadAsset(signal)).rejects.toThrow(/불러오지/);
    expect(fetch).toHaveBeenCalledTimes(7);
    expect(cancel).toHaveBeenCalledTimes(5);
    expect(signal.aborted).toBe(false);
  });
});
