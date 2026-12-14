import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

import { readFileSync } from 'node:fs';

const noticeFile = 'third-party-licenses.txt';
// Vite discovers production dependencies from the final chunks. The dev
// server has no bundle, so serve the installed notices for the same UI.
function installedNotices() {
  return ['react', 'react-dom', 'scheduler', 'lucide-react', 'three'].map(name => {
    const dir = new URL('./node_modules/' + name + '/', import.meta.url);
    const { version } = JSON.parse(readFileSync(new URL('package.json', dir), 'utf8'));
    const text = readFileSync(new URL('LICENSE', dir), 'utf8').trim();
    return { name, version, text };
  });
}

// Share the map's search vocabulary without downloading its geometry on the directory page.
const surfaceNames = ['body.glb', 'body-extra.glb'].flatMap(file => {
  const glb = readFileSync(new URL('./public/anatomy/' + file, import.meta.url));
  const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  return json.nodes.map(({ name, extras }: { name: string; extras: Record<string, string> }) => {
    const { label, en, area, side, layer } = extras;
    return { id: name, label, en, area, side, layer };
  });
});

export default defineConfig({
  define: { __ATLAS_NAMES__: JSON.stringify(surfaceNames) },
  build: { license: { fileName: noticeFile } },
  plugins: [react(), {
    name: 'web-license-notices',
    configureServer(server) {
      server.middlewares.use('/' + noticeFile, (_req, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(installedNotices().map(p => p.name + ' - ' + p.version + '\n\n' + p.text).join('\n\n'));
      });
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const file = bundle[noticeFile];
        if (file?.type !== 'asset' || typeof file.source !== 'string') this.error('웹 라이선스 고지 파일이 없습니다.');
        const sections = file.source.split('\n## ');
        for (const { name, version, text } of installedNotices()) {
          if (!text || !sections.some(s => s.startsWith(name + ' - ' + version + ' ') && s.includes(text))) {
            this.error(name + ' 라이선스 원문이 누락되었습니다.');
          }
        }
        // Static hosts may serve text/plain without a charset. Preserve © there too.
        file.source = '\uFEFF' + file.source;
      },
    },
  }],
  server: {
    host: '127.0.0.1', port: 5173, strictPort: true,
    proxy: { '/v1': process.env.API_TARGET ?? 'http://127.0.0.1:8001' },
  },
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.ts'], include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
