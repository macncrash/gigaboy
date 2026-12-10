// Vite plugin: packs assets/glb/*.glb (+ their catalogue contracts) into the
// JS bundle as one deflated base64 blob, so the single-file build needs no
// fetch() and works from file://.  import { PACK, INDEX, CATALOG } from 'virtual:gb-assets'
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export function gbAssets({ dir = process.env.GB_GLB_DIR || 'assets/glb', catalog = 'assets/catalog' } = {}) {
  const V = 'virtual:gb-assets';
  const R = '\0' + V;
  let root = process.cwd();
  return {
    name: 'gb-assets',
    configResolved(c) { root = c.root; },
    resolveId(id) { if (id === V) return R; },
    load(id) {
      if (id !== R) return;
      const d = path.resolve(root, dir);
      const c = path.resolve(root, catalog);
      this.addWatchFile(d);
      const files = fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.glb')).sort() : [];
      const index = [];
      const bufs = [];
      let off = 0;
      for (const f of files) {
        const b = fs.readFileSync(path.join(d, f));
        this.addWatchFile(path.join(d, f));
        index.push([f.slice(0, -4), off, b.length]);
        bufs.push(b);
        off += b.length;
      }
      const cat = {};
      if (fs.existsSync(c)) for (const f of fs.readdirSync(c).filter((f) => f.endsWith('.json')).sort()) {
        this.addWatchFile(path.join(c, f));
        const j = JSON.parse(fs.readFileSync(path.join(c, f), 'utf8'));
        cat[j.name] = { kind: j.kind ?? 'static', size: j.size, paint: j.paint, placeholder_color: j.placeholder_color, ...(j.lots ? { lots: j.lots } : {}), ...(j.variants ? { variants: j.variants } : {}) };
      }
      const pack = zlib.deflateRawSync(Buffer.concat(bufs), { level: 9 }).toString('base64');
      return `export const PACK=${JSON.stringify(pack)};\nexport const INDEX=${JSON.stringify(index)};\nexport const CATALOG=${JSON.stringify(cat)};\n`;
    },
    configureServer(server) {
      const d = path.resolve(root, dir);
      server.watcher.add(d);
      const bump = (f) => {
        if (!f.startsWith(d)) return;
        const m = server.moduleGraph.getModuleById(R);
        if (m) server.moduleGraph.invalidateModule(m);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', bump).on('change', bump).on('unlink', bump);
    },
  };
}
