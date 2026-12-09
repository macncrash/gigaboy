// Shared harness plumbing: build the game in harness mode into a scratch dir,
// launch headless Chromium against the file:// build, and collect errors and
// network requests. No dev server, no ports — many worktrees can run at once.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Tiny argv parser: --key value, --flag, and bare positionals.
export function parseArgs(argv = process.argv.slice(2)) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next != null && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else args[key] = true;
    } else args._.push(a);
  }
  return args;
}

export function scratchDir(args = {}) {
  const dir = path.resolve(
    typeof args.scratch === 'string' ? args.scratch : process.env.GB_SCRATCH || path.join(os.tmpdir(), 'gigaboy-harness')
  );
  mkdirSync(dir, { recursive: true });
  return dir;
}

// `vite build --mode harness` into <scratch>/harness (cache in <scratch>/vitecache).
export function build({ scratch, quiet = true } = {}) {
  const out = path.join(scratch, 'harness');
  const vite = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const r = spawnSync(process.execPath, [vite, 'build', '--mode', 'harness', '--logLevel', quiet ? 'warn' : 'info'], {
    cwd: ROOT,
    env: { ...process.env, GB_OUT: out, GB_CACHE: path.join(scratch, 'vitecache') },
    stdio: quiet ? 'pipe' : 'inherit',
    encoding: 'utf8',
  });
  if (r.status !== 0) {
    throw new Error(`harness build failed:\n${r.stdout || ''}\n${r.stderr || ''}`);
  }
  return path.join(out, 'index.html');
}

// Under Rosetta (x64 Node on Apple Silicon) Puppeteer picks the x64 Chrome,
// which times out. Prefer GB_CHROME, else the newest arm64 build in the cache.
function chromePath() {
  if (process.env.GB_CHROME) return process.env.GB_CHROME;
  if (process.platform !== 'darwin' || os.arch() !== 'x64') return undefined;
  const base = path.join(os.homedir(), '.cache', 'puppeteer', 'chrome');
  if (!existsSync(base)) return undefined;
  const builds = readdirSync(base)
    .filter((d) => d.startsWith('mac_arm-'))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .reverse();
  for (const b of builds) {
    const exe = path.join(
      base,
      b,
      'chrome-mac-arm64',
      'Google Chrome for Testing.app',
      'Contents',
      'MacOS',
      'Google Chrome for Testing'
    );
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

const GPU_ARGS = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl'];
const FALLBACK_ARGS = [
  ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'],
  ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl'],
];

async function probeWebGL(browser) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return null;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'webgl2';
    });
  } finally {
    await page.close();
  }
}

// Launch headless Chromium with a working WebGL2 context.
export async function launch() {
  const executablePath = chromePath();
  for (const args of [GPU_ARGS, ...FALLBACK_ARGS]) {
    let browser;
    try {
      browser = await puppeteer.launch({ headless: true, executablePath, args, protocolTimeout: 600000 });
      const gpu = await probeWebGL(browser);
      if (gpu) {
        browser.gbGpu = gpu;
        return browser;
      }
    } catch (e) {
      if (args === FALLBACK_ARGS.at(-1)) throw e;
    }
    await browser?.close();
  }
  throw new Error('no WebGL2 available in headless Chromium');
}

// Open the harness build. viewport: {width, height, deviceScaleFactor, mobile}.
export async function openGame(browser, indexHtml, { width = 1280, height = 720, deviceScaleFactor = 1, mobile = false } = {}) {
  const page = await browser.newPage();
  const log = { errors: [], consoleErrors: [], requests: [] };
  page.on('pageerror', (e) => log.errors.push(String(e?.message || e)));
  page.on('console', (m) => {
    if (m.type() === 'error') log.consoleErrors.push(m.text());
  });
  page.on('request', (r) => log.requests.push(r.url()));
  await page.setViewport({ width, height, deviceScaleFactor, isMobile: mobile, hasTouch: mobile });
  await page.goto(pathToFileURL(indexHtml).href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game?.debug, { timeout: 30000 });
  await page.evaluate(() => window.__game.debug.ready);
  page.gbLog = log;
  return page;
}

export function badRequests(log) {
  return log.requests.filter((u) => !/^(file|data|blob):/.test(u));
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
