import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

// Gives each build of the app shell its own service worker cache, so that a
// deploy installs a new worker and the previous cache is deleted.
function serviceWorkerCacheVersion(): Plugin {
  let outDir = '';
  return {
    name: 'lumio-sw-cache-version',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const read = (file: string) =>
        readFileSync(resolve(outDir, file), 'utf8');
      const worker = read('sw.js');
      const hash = createHash('sha256').update(worker);
      // index.html names the hashed bundles, so it changes whenever they do.
      for (const file of [
        'index.html',
        'manifest.webmanifest',
        'lumio-icon.svg',
      ])
        hash.update(read(file));
      if (!worker.includes('__BUILD_ID__'))
        this.error('sw.js has no __BUILD_ID__ placeholder');
      writeFileSync(
        resolve(outDir, 'sw.js'),
        worker.replace('__BUILD_ID__', hash.digest('hex').slice(0, 12)),
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorkerCacheVersion()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    proxy: {
      '/api': process.env.LUMIO_API_PROXY_TARGET ?? 'http://127.0.0.1:3000',
    },
  },
});
