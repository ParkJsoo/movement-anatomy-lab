import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';

const loopback = new Set(['127.0.0.1', 'localhost', '[::1]']);

function plainUrl(value: string, message: string) {
  let url: URL;
  try { url = new URL(value); } catch { throw Error(message); }
  if (url.username || url.password || /[?#@\\\s]/.test(value) || url.port === '0') throw Error(message);
  return url;
}

export function localApi(value = 'http://127.0.0.1:8001') {
  const message = 'API_TARGET must be a loopback HTTP origin.';
  const url = plainUrl(value, message);
  if (url.protocol !== 'http:' || !loopback.has(url.hostname) || url.pathname !== '/') throw Error(message);
  return url.origin;
}

export function catalogAddress(value?: string) {
  if (!value) return '';
  const message = 'Use a plain catalog JSON path on this site, HTTPS or loopback.';
  const path = value.startsWith('/') && !value.startsWith('//');
  const url = plainUrl(path ? 'https://local.invalid' + value : value, message);
  if ((path && url.pathname !== value) || url.pathname.includes('//')) throw Error(message);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback.has(url.hostname))) ||
      !/^\/[a-zA-Z0-9_./-]+\.json$/.test(url.pathname)) throw Error(message);
  return path ? url.pathname : url.href;
}

// Only the pinned, bundled reference files are part of a local static build.
// Never copy the contents of a developer's public directory wholesale.
export function referenceFile(root: string, name: string, digest: string) {
  const file = resolve(root, name);
  if (!file.startsWith(root + sep)) throw Error('Invalid static file path.');
  let bytes: Buffer;
  try {
    const stat = statSync(file);
    if (realpathSync(file) !== file || !stat.isFile() || stat.size > 128 * 1024 * 1024) throw Error();
    bytes = readFileSync(file);
  } catch { throw Error('Invalid static file path or size.'); }
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('Static file checksum mismatch.');
  return bytes;
}
