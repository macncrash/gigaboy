import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The production build inlines everything (JS, CSS, three.js) into one
// self-contained index.html — drop it anywhere or send it to a friend.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  server: {
    host: true,
    // Do NOT auto-open a browser tab — it hijacks the user's default browser.
    // Open http://localhost:5173 yourself when you want to play.
    open: false,
  },
});
