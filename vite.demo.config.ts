import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** Builds the static demo: the real interface and engine, with in-memory stand-ins for Node's modules and the server. */
const demo = (f: string) => path.resolve(import.meta.dirname, 'demo', f);
const pages = demo('public/files');

export default defineConfig({
  root: demo(''),
  base: './',
  plugins: [react()],
  define: { __PAGE_SIZES__: JSON.stringify(Object.fromEntries(fs.readdirSync(pages).map((f) => [f, fs.statSync(path.join(pages, f)).size]))) },
  resolve: {
    alias: [
      { find: /^node:(fs|path|events|crypto)$/, replacement: demo('shims/$1.ts') },
      { find: /^read-excel-file\/node$/, replacement: demo('shims/excel.ts') },
      { find: /^\.\/checkpoints\.ts$/, replacement: demo('shims/checkpoints.ts') },
      { find: /^\.\.?\/api\.ts$/, replacement: demo('api.ts') },
    ],
  },
  build: { outDir: path.resolve(import.meta.dirname, 'dist-demo'), emptyOutDir: true, chunkSizeWarningLimit: 3000 },
  server: { host: '127.0.0.1', port: 5174 },
});
