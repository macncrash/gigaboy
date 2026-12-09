import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { gbAssets } from './scripts/vite-gb-assets.mjs';

// The production build inlines everything (JS, CSS, three.js) into one
// self-contained index.html — drop it anywhere or send it to a friend.
export default defineConfig({
  base: './',
  // GB_OUT / GB_CACHE let the harness build into its own scratch dir, so many
  // worktrees can build + test at once without touching dist/.
  cacheDir: process.env.GB_CACHE || 'node_modules/.vite',
  build: { outDir: process.env.GB_OUT || 'dist', emptyOutDir: true },
  // gbAssets packs assets/glb/*.glb into the bundle (virtual:gb-assets).
  plugins: [gbAssets(), viteSingleFile()],
  server: {
    host: true,
    // Do NOT auto-open a browser tab — it hijacks the user's default browser.
    // Open http://localhost:5173 yourself when you want to play.
    open: false,
  },
});
