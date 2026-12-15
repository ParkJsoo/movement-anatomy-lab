// @vitest-environment node
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { archiveCatalogs, loadCatalog, type Study } from './motion';
import { motionStudyVersion, savedEdition, savedItem } from './motionScene';

const url = new URL('https://example.org/data/catalog.json');
const signal = new AbortController().signal;
const first = { manifest: 'one.json', manifestSha256: '1'.repeat(64), label: '짧게', condition: '중간까지', starts: [0],
  identity: { clip: 'clip1', asset: 'a', explanation: 'e' } };
const older: Study = {
  id: 'elbow', region: '팔', label: '팔꿈치 펴기', observation: '위팔을 세우세요.',
  phases: [{ label: '시작', explanation: '팔꿈치가 굽혀져 있습니다.' }],
  clips: [first, { ...first, label: '길게', manifest: 'two.json', manifestSha256: '2'.repeat(64),
    identity: { ...first.identity, clip: 'clip2' } }],
  attributions: [{ credit: '권리자', source: url.href, license: '표시', licenseUrl: url.href, changes: '표면' }],
};
const current = { ...older, observation: '위팔을 고정하세요.' };
const scene = { version: 1, study: older.id, content: motionStudyVersion(older), clips: older.clips.map(c => c.identity) };
const archive = JSON.stringify({ version: 1, studies: [older], archives: [{ catalog: 'ignored.json' }] });
const entry = { catalog: 'original-indexed.json', sha256: createHash('sha256').update(archive).digest('hex') };

afterEach(() => vi.unstubAllGlobals());

describe('저장한 운동의 판본 선택', () => {
  it('이전 저장과 즐겨찾기를 구분하고 중복·혼합 주소를 순서와 관계없이 거부한다', () => {
    const read = (suffix: string) => savedItem(new URLSearchParams('study=elbow&' + suffix));
    expect(read('')).toBeUndefined();
    expect(read('saved=1')).toBeNull();
    expect(read('item=abc')).toBe('abc');
    for (const suffix of ['saved=0', 'saved=0&saved=1', 'saved=1&saved=0', 'item=', 'item=a&item=b',
      'item=a&saved=1', 'saved=1&item=a', 'study=knee&item=a', 'structure=FJ1486&saved=1', 'variant=x&item=a'])
      expect(() => read(suffix)).toThrow(/주소/);
  });

  it('현재 판본이 맞으면 보관 목록을 확인하거나 내려받지 않는다', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const saved = { ...scene, content: motionStudyVersion(current) };
    expect(await savedEdition(saved, older.id, current, [{}], url, signal)).toEqual({ study: current, url });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('클립 파일이 같아도 조건별 설명을 붙이기 전 저장은 당시 카탈로그로 연다', async () => {
    const guide = { observation: '현재 안내', phases: [{ label: '시작', explanation: '현재 단계' }] };
    const updated: Study = { ...older, clips: [{ ...first, guide }, older.clips[1]] };
    expect(scene.content).toBe(JSON.stringify([older.label, older.region, older.observation,
      [['시작', '팔꿈치가 굽혀져 있습니다.']], older.clips.map(c => [c.manifestSha256, c.label, c.condition, c.starts])]));
    await expect(savedEdition(scene, older.id, updated, [], url, signal)).rejects.toThrow(/버전/);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(archive)));
    const saved = await savedEdition(scene, older.id, updated, [entry], url, signal);
    expect(saved.archived).toBe(entry.sha256);
    expect(saved.study.clips[0].guide).toBeUndefined();
  });

  it('이전 목록 열한 개를 순서대로 유지하고 열두 번째부터 거절한다', () => {
    const entries = Array.from({ length: 12 }, (_, i) => ({
      catalog: `old-${i}.json`, sha256: i.toString(16).repeat(64),
    }));
    expect(archiveCatalogs(entries.slice(0, 11), url).map(item => item.sha256))
      .toEqual(entries.slice(0, 11).map(item => item.sha256));
    expect(() => archiveCatalogs(entries, url)).toThrow(/보관/);
  });

  it('같은 폴더의 명시한 파일명과 검증 정보만 허용한다', () => {
    for (const catalog of ['../a.json', 'a/old.json', '//evil.org/x.json', 'https://example.org/old.json',
      'file:a.json', 'base%2fa.json', 'a.json?x=1', 'a.json#one', 'catalog.json', 'a.json\n'])
      expect(() => archiveCatalogs([{ ...entry, catalog }], url)).toThrow(/보관/);
    for (const value of [null, {}, [null], [entry, entry], [entry, { ...entry, catalog:'other.json' }],
      [entry, { ...entry, sha256:'a'.repeat(64) }], [{ ...entry, sha256:'bad' }]])
      expect(() => archiveCatalogs(value, url)).toThrow(/보관/);
    expect(archiveCatalogs(undefined, url)).toEqual([]);
  });

  it('운동이 보관본에만 남아 있어도 판본을 확인하며 중첩 목록은 따르지 않는다', async () => {
    const fetch = vi.fn(async () => new Response(archive));
    vi.stubGlobal('fetch', fetch);
    const selected = await savedEdition(scene, older.id, undefined, [entry], url, signal);
    expect(selected.study.id).toBe(older.id);
    expect(selected.archived).toBe(entry.sha256);
    expect(fetch).toHaveBeenCalledWith(new URL(entry.catalog, url), {
      signal: expect.any(AbortSignal), redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
    });
    expect((await loadCatalog(selected.url, signal, entry.sha256)).archives).toBeUndefined();
  });

  it('보관 목록이 없거나 클립·자산·설명 중 하나라도 다르면 원본만 보존한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(archive)));
    await expect(savedEdition(scene, older.id, current, undefined, url, signal)).rejects.toThrow(/보존/);
    for (const forged of [{ ...scene, version: 2 }, { ...scene, study: 'knee' }, { ...scene, content:'changed' },
      ...['clip','asset','explanation'].map(key => ({ ...scene, clips: [scene.clips[0], { ...scene.clips[1], [key]:'changed' }] }))])
      await expect(savedEdition(forged, older.id, current, [entry], url, signal)).rejects.toThrow(/보존/);
  });

  it('보관 파일이 손상되거나 요청이 중단되면 다음 후보를 대신 열지 않는다', async () => {
    const fetch = vi.fn(async () => new Response(archive + ' '));
    vi.stubGlobal('fetch', fetch);
    const entries = [entry, { catalog:'other.json', sha256:'f'.repeat(64) }];
    await expect(savedEdition(scene, older.id, current, entries, url, signal)).rejects.toThrow(/보관 목록/);
    await expect(savedEdition(scene, older.id, current, entries, url, AbortSignal.abort())).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
