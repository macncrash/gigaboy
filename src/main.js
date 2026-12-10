// Bootstrap only: styles, assets, the Game, audio + UI bindings, screen flow.
// The static "Loading…" card in index.html stays up until the menu is ready;
// if anything in boot fails (no WebGL, WebAssembly blocked, a rejected load),
// the card turns into a readable message instead of a blank page.
import './styles/base.css';
import './styles/screens.css';
import './styles/hud.css';
import './styles/touch.css';
import './styles/retro.css';
import './placeholders/index.js';
import { assets } from './assets/AssetLibrary.js';
import { Game } from './game/Game.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { bindAudio } from './audio/bindings.js';
import { mountFlow } from './ui/flow.js';
import { installShadowPass } from './render/ShadowRig.js';
import { yieldTask } from './assets/schedule.js';

let booted = false;

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Replace the loading card with a message the player can act on. */
function showBootError(err) {
  if (booted) return; // after boot, errors belong to the game, not the loader
  const el = document.getElementById('boot') || document.body.appendChild(document.createElement('div'));
  el.id = 'boot';
  el.className = 'boot error';
  el.setAttribute('role', 'alert');
  const msg = String(err?.message || err || 'unknown error');
  let what = 'Something went wrong while starting the game.';
  let fix = 'Try reloading the page. If it keeps happening, try another browser.';
  if (err?.code === 'webgl' || /webgl|context/i.test(msg)) {
    what = 'This browser or device cannot show 3D graphics (WebGL is off or unavailable).';
    fix = 'Turn on hardware acceleration / WebGL in your browser settings, or open the game in a recent Chrome, Safari, Firefox or Edge.';
  } else if (/wasm|webassembly/i.test(msg) || typeof WebAssembly === 'undefined') {
    what = 'This browser has WebAssembly turned off, and the game needs it to load its models.';
    fix = 'Allow WebAssembly (some lockdown or strict security modes block it), or try another browser.';
  }
  el.innerHTML = '';
  const add = (cls, text) => {
    const d = document.createElement('div');
    d.className = cls;
    d.textContent = text;
    el.appendChild(d);
  };
  add('boot-title', "Can't start GIGaBOY");
  add('boot-msg', what);
  add('boot-msg', fix);
  add('boot-detail', msg.slice(0, 200));
}

// Failures that escape boot() (a rejected promise in a loader, an error
// thrown from a callback) also land on the card while still booting.
window.addEventListener('error', (e) => showBootError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => showBootError(e.reason));

async function boot() {
  if (!hasWebGL()) throw Object.assign(new Error('WebGL is not available'), { code: 'webgl' });
  await assets.loadAll();
  await yieldTask(); // let the loading card paint between the big steps (slow phones)
  const game = new Game(document.getElementById('game-canvas'), { assets });
  installShadowPass(game.renderer.three, game.quality); // shadow proxies + a step-down that sheds the shadow pass
  // Production: no synchronous program-status query after every shader compile
  // (a stall per program on the first frames). The harness keeps the check so
  // smoke runs still report shader errors.
  if (!(import.meta.env.DEV || import.meta.env.MODE === 'harness')) game.renderer.three.debug.checkShaderErrors = false;
  await yieldTask();
  const audio = new AudioEngine();
  bindAudio(game.bus, audio);
  audio.attach?.({ time: game.time, hazards: game.hazards }); // true slow-motion scale + live hazard positions for the loops
  const flow = mountFlow({
    game,
    audio,
    uiRoot: document.getElementById('ui-root'),
    appEl: document.getElementById('app'),
  });

  // Debug/harness handle (window.__game.debug). Dead-code-eliminated from the
  // production bundle: neither condition can be true in a normal `vite build`.
  if (import.meta.env.DEV || import.meta.env.MODE === 'harness') {
    const { installDebug } = await import('./core/Debug.js');
    installDebug({ game, audio, flow });
  }
  booted = true;
  window.__gbBooted = true;
  document.getElementById('boot')?.remove();
}

boot().catch(showBootError);
