// Launch headless Chromium for the harness. On Apple Silicon with an x64 Node
// (Rosetta), Puppeteer's default x64 Chrome is too slow to start, so prefer an
// arm64 build from the Puppeteer cache when one exists. Override with GB_CHROME.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer';

export function chromePath() {
  if (process.env.GB_CHROME) return process.env.GB_CHROME;
  if (process.platform !== 'darwin' || process.arch !== 'x64') return undefined;
  const base = path.join(os.homedir(), '.cache/puppeteer/chrome');
  if (!fs.existsSync(base)) return undefined;
  const hits = fs.readdirSync(base).filter((d) => d.startsWith('mac_arm-')).sort().reverse()
    .map((d) => path.join(base, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
    .filter((p) => fs.existsSync(p));
  return hits[0];
}

export async function launch(extraArgs = []) {
  return puppeteer.launch({
    headless: true,
    executablePath: chromePath(),
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', ...extraArgs],
  });
}
