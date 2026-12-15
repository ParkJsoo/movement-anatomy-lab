import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { referenceFile } from './buildPolicy';
import files from './static-files.json';

const sha = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');
// Pin the selection independently of changes to the default viewer.
const basePin = 'fd4f811993bb4bb2d764bce03b9722d972d4b3a0ede7ea5e7d61ebf307a720ae';
const catalogPin = '793f4c7e28d372ba30b71716c0f578f48af9767b4b448b06ba43eced8343189d';
export const wristPin = '827fe24dcaf44fb28f56acfbd9a7b2b09fd7254e0e311c5ac3564d2ae3dfb2cd';

export function demoAssets(publicRoot: string, directory?: string) {
  const base = Object.entries(files).filter(([name]) => name === 'licenses.html' ||
    /^anatomy\/(body(-extra)?\.glb|manifest\.json|meshes\/FJ\d+\.json)$/.test(name));
  if (sha(JSON.stringify(base.sort())) !== basePin) throw Error('Review the demo file selection.');
  const assets = new Map<string, Buffer>();
  for (const [name, hash] of base) assets.set(name, referenceFile(publicRoot, name, hash));
  if (directory === undefined) return assets;

  // Never copy the source directory, original index, or archive references.
  const root = resolve(directory);
  const catalog = JSON.parse(referenceFile(root, 'catalog.json', catalogPin).toString());
  const studies = catalog.studies.filter((study: { id: string }) => study.id === 'wrist-motion');
  const selected = Buffer.from(JSON.stringify({ version: catalog.version, studies }));
  if (sha(selected) !== wristPin) throw Error('Unexpected wrist edition.');
  assets.set('movement/catalog.json', selected);
  for (const clip of studies[0].clips) {
    const bytes = referenceFile(root, clip.manifest, clip.manifestSha256);
    assets.set('movement/' + clip.manifest, bytes);
    const manifest = JSON.parse(bytes.toString());
    const folder = clip.manifest.slice(0, clip.manifest.lastIndexOf('/') + 1);
    for (const file of ['mesh.json', 'motion.bin', ...[0,1,2,3,4].map(i => 'phase-' + i + '.jpg')]) {
      const meta = manifest.files[file];
      const data = referenceFile(root, folder + file, meta.sha256);
      if (data.length !== meta.bytes) throw Error('Unexpected demo asset size.');
      assets.set('movement/' + folder + file, data);
    }
  }
  return assets;
}

export function reserveDemoRoot(root: string) {
  const parent = dirname(root);
  mkdirSync(parent, { recursive: true });
  if (realpathSync(parent) !== parent) throw Error('Invalid demo build directory.');
  mkdirSync(root, { mode: 0o700 });
}

// Check disk against the intended inputs and generated chunks, then write
// the inventory outside the directory that the static server will see.
export function verifyDemo(root: string, assets: Map<string, Buffer>, generated: Map<string, string | Uint8Array>) {
  const site = join(root, 'site');
  const expected = new Map<string, string | Uint8Array>(assets);
  for (const [name, bytes] of generated) {
    if (!['index.html', 'third-party-licenses.txt'].includes(name) && !/^assets\/[\w-]+-[\w-]{8}\.(js|css)$/.test(name))
      throw Error('Unexpected demo output.');
    if (name.endsWith('.js') && /\/v1\/|VITE_|127\.0\.0\.1|localhost|calf-start\.bin|\/anatomy\/static\/|sourceMappingURL=/.test(Buffer.from(bytes).toString()))
      throw Error('Local configuration or excluded asset path in demo.');
    expected.set(name, bytes);
  }
  const inventory = [];
  for (const entry of readdirSync(site, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const name = relative(site, join(entry.parentPath, entry.name)).replaceAll('\\', '/');
    const bytes = expected.get(name);
    if (!entry.isFile() || bytes === undefined) throw Error('Unexpected file in demo.');
    const sha256 = sha(bytes);
    const size = referenceFile(site, name, sha256).length;
    inventory.push({ name, bytes: size, sha256 });
    expected.delete(name);
  }
  if (expected.size || !generated.has('index.html') || !generated.has('third-party-licenses.txt'))
    throw Error('Incomplete demo.');
  inventory.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  writeFileSync(join(root, 'inventory.json'), JSON.stringify(inventory, null, 2) + '\n', { flag: 'wx' });
}
