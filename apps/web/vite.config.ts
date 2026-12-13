import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

import { readFileSync } from 'node:fs';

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
  plugins: [react()],
  server: {
    host: '127.0.0.1', port: 5173, strictPort: true,
    proxy: { '/v1': process.env.API_TARGET ?? 'http://127.0.0.1:8001' },
  },
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.ts'], include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
