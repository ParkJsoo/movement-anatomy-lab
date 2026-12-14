// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { catalogAddress, localApi, referenceFile } from '../buildPolicy';
import files from '../static-files.json';

describe('local web configuration', () => {
  it('only proxies a loopback HTTP origin and does not echo rejected settings', () => {
    expect(localApi()).toBe('http://127.0.0.1:8001');
    expect(localApi('http://[::1]:8002/')).toBe('http://[::1]:8002');
    expect(localApi('http://localhost:5174')).toBe('http://localhost:5174');
    for (const value of ['https://example.invalid', 'http://localhost.example.invalid',
      'http://localhost/path', 'http://localhost:0', 'http://localhost/?test', 'http://example@localhost', 'bad']) {
      expect(() => localApi(value)).toThrow(/^API_TARGET must be a loopback HTTP origin\.$/);
    }
  });

  it('only accepts plain catalog paths and explicit trusted transports', () => {
    expect(catalogAddress()).toBe('');
    for (const url of ['/clips/catalog.json', 'http://127.0.0.1:5376/catalog.json', 'https://example.org/catalog.json']) {
      expect(catalogAddress(url)).toBe(url);
    }
    for (const url of ['//example.invalid/catalog.json', 'http://example.invalid/catalog.json',
      '/a/..//example.invalid/catalog.json', '/a//file.json', '/catalog.json?query', '/catalog.json#hash', '/catalog.json/next', 'data:text/plain,example']) {
      expect(() => catalogAddress(url)).toThrow(/plain catalog/);
    }
  });

  it('checks every reference file and rejects mismatched content and paths outside public', () => {
    const root = fileURLToPath(new URL('../public', import.meta.url));
    for (const [name, digest] of Object.entries(files)) expect(referenceFile(root, name, digest).length).toBeGreaterThan(0);
    expect(() => referenceFile(root, 'licenses.html', '0'.repeat(64))).toThrow(/checksum/);
    expect(() => referenceFile(root, '../index.html', '0'.repeat(64))).toThrow(/path/);
  });
});
