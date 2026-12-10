// Node side of the harness pilot: bundles scripts/harness/pilot.js (which
// wraps src/core/Autopilot.js) into an IIFE and injects it into a harness
// page as window.__pilot. See pilot.js for what it adds (dog sense, --human).
import { buildSync } from 'esbuild';
import path from 'node:path';
import { ROOT } from './lib.mjs';

let code = null;

export function pilotSource() {
  if (code) return code;
  const r = buildSync({
    entryPoints: [path.join(ROOT, 'scripts/harness/pilot.js')],
    bundle: true,
    format: 'iife',
    globalName: '__pilot',
    write: false,
    target: 'es2022',
    logLevel: 'error',
  });
  code = r.outputFiles[0].text;
  return code;
}

/** Make window.__pilot available in `page` (idempotent per page). */
export async function injectPilot(page) {
  const has = await page.evaluate(() => !!window.__pilot);
  if (!has) await page.addScriptTag({ content: pilotSource() });
}
