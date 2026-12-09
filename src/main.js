// Bootstrap only: styles, assets, the Game, audio + UI bindings, screen flow.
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

async function boot() {
  await assets.loadAll();
  const game = new Game(document.getElementById('game-canvas'), { assets });
  const audio = new AudioEngine();
  bindAudio(game.bus, audio);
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
}

boot();
