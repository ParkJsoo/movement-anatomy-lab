// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { afterEach, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { demoAssets, verifyDemo } from '../demoPolicy';

const publicRoot = resolve('public');
const temp: string[] = [];
function workspace() {
  const path = mkdtempSync(join(realpathSync(tmpdir()), 'viewer-'));
  temp.push(path);
  mkdirSync(join(path, 'site'));
  return path;
}
afterEach(() => { for (const path of temp.splice(0)) rmSync(path, { recursive:true }); });

it('selects only the atlas, original right leg and notices without a pinned motion edition', () => {
  const assets = demoAssets(publicRoot);
  const leg = JSON.parse(assets.get('anatomy/manifest.json')!.toString());
  expect(leg.structures).toHaveLength(34);
  expect([...assets.keys()].sort()).toEqual([
    'anatomy/body.glb', 'anatomy/body-extra.glb', 'anatomy/manifest.json', 'licenses.html',
    ...leg.structures.map(({ mesh }: { mesh:string }) => 'anatomy/' + mesh),
  ].sort());
});

it('rejects an unreviewed input or symlink instead of falling back to another edition', () => {
  const root = workspace();
  writeFileSync(join(root, 'catalog.json'), '{"version":1,"studies":[]}');
  expect(() => demoAssets(publicRoot, root)).toThrow(/checksum/);
  const other = workspace();
  symlinkSync(join(root, 'catalog.json'), join(other, 'catalog.json'));
  expect(() => demoAssets(publicRoot, other)).toThrow(/path/);
});

it('blocks an output override before writing into an existing directory', () => {
  const root = workspace();
  const path = join(root, 'site', 'index.html');
  writeFileSync(path, 'existing');
  const attempt = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'demo',
    '--outDir', join(root, 'site')], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  expect(attempt.status).toBe(1);
  expect(attempt.stderr).toContain('fresh, isolated output');
  expect(readFileSync(path, 'utf8')).toBe('existing');
});

it('only writes an inventory outside a complete, byte-matched site', () => {
  const generated = new Map([['index.html', 'html'], ['third-party-licenses.txt', 'licenses']]);
  const assets = new Map([['licenses.html', Buffer.from('credits')]]);
  for (const fault of ['extra','missing','changed','link','api','valid']) {
    const root = workspace();
    const site = join(root, 'site');
    for (const [name, text] of generated) writeFileSync(join(site, name), text);
    if (fault !== 'missing') writeFileSync(join(site, 'licenses.html'), fault === 'changed' ? 'wrong' : 'credits');
    if (fault === 'extra') writeFileSync(join(site, 'assets-archive.json'), '{}');
    if (fault === 'link') symlinkSync(join(site, 'index.html'), join(site, 'other.html'));
    const bundle = new Map(generated);
    if (fault === 'api') bundle.set('assets/app-abcdefgh.js', '/v1/anatomy/questions');
    if (fault !== 'valid') {
      expect(() => verifyDemo(root, assets, bundle)).toThrow();
      expect(() => readFileSync(join(root, 'inventory.json'))).toThrow();
    } else {
      verifyDemo(root, assets, bundle);
      expect(JSON.parse(readFileSync(join(root, 'inventory.json'), 'utf8'))).toHaveLength(3);
    }
  }
});
