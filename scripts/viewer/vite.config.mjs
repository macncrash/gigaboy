import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'node:path';
import { gbAssets } from '../vite-gb-assets.mjs';

const root = path.resolve(import.meta.dirname, '../..');
export default defineConfig({
  root: path.resolve(import.meta.dirname, 'page'),
  base: './',
  plugins: [gbAssets({ dir: process.env.GB_GLB_DIR || path.join(root, 'assets/glb'), catalog: path.join(root, 'assets/catalog') }), viteSingleFile()],
  build: { outDir: process.env.GB_OUT, emptyOutDir: true, target: 'esnext' },
  cacheDir: process.env.GB_CACHE,
});
