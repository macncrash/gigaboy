import './style.css';
import { Game } from './game/Game.js';
import { Hud } from './ui/Hud.js';
import { MainMenu } from './ui/screens/MainMenu.js';
import { Loadout } from './ui/screens/Loadout.js';
import { Summary } from './ui/screens/Summary.js';
import { Shop } from './ui/screens/Shop.js';
import { Leaderboard } from './ui/screens/Leaderboard.js';
import { TouchControls } from './ui/TouchControls.js';
import { submitScore } from './data/leaderboard.js';
import { loadProfile, saveProfile } from './data/profile.js';
import { UPGRADES, upgradeCost } from './data/upgrades.js';
import { LEVELS } from './data/levels.js';
import { AudioEngine } from './audio/AudioEngine.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');

const game = new Game(canvas);
const hud = new Hud(uiRoot);
const audio = new AudioEngine();
game.audio = audio;
let profile = loadProfile();

// On-screen touch controls (mobile). Shown only on touch devices; the game
// reads their state through Input. Keyboard/mouse still work everywhere.
const isTouch =
  (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ||
  navigator.maxTouchPoints > 0 ||
  'ontouchstart' in window;
const touch = new TouchControls(uiRoot);
game.input.touch = touch;
touch.onThrow = () => game.input.onThrow?.(null);
touch.onPause = () => setPaused(!game.paused);
document.getElementById('app').classList.toggle('is-touch', isTouch);

// --- transient toast (top-center) ---
let toastEl = null;
let toastTimer = null;
function toast(text) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    uiRoot.appendChild(toastEl);
  }
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1300);
}

// --- pause overlay (Cmd/Ctrl+P) ---
let pauseEl = null;
function setPaused(p) {
  if (!game.running) return;
  if (p) {
    game.pause();
    audio.stopMusic();
    if (!pauseEl) {
      pauseEl = document.createElement('div');
      pauseEl.className = 'pause-overlay';
      pauseEl.innerHTML = `<div class="pause-card">
        <h2>Paused</h2>
        <p>⌘/Ctrl + P to resume · Tab music · +/- volume · M mute</p>
        <button data-act="resume">Resume</button>
      </div>`;
      pauseEl.querySelector('[data-act="resume"]').onclick = () => setPaused(false);
      uiRoot.appendChild(pauseEl);
    }
    pauseEl.style.display = 'flex';
  } else {
    game.resume();
    audio.startMusic();
    if (pauseEl) pauseEl.style.display = 'none';
  }
}

// Global hotkeys: mute, music switch, volume, pause.
window.addEventListener('keydown', (e) => {
  const k = e.key;
  if ((e.metaKey || e.ctrlKey) && k.toLowerCase() === 'p') {
    e.preventDefault();
    if (game.running) setPaused(!game.paused);
    return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    toast(`♪ ${audio.nextTrack()}`);
    return;
  }
  if (k === '+' || k === '=') {
    toast(`🔊 Volume ${audio.volumeUp()}%`);
    return;
  }
  if (k === '-' || k === '_') {
    toast(`🔉 Volume ${audio.volumeDown()}%`);
    return;
  }
  if (k.toLowerCase() === 'm') toast(audio.toggleMute() ? '🔇 Muted' : '🔊 Unmuted');
});

// Easter egg: the Konami code toggles a retro CRT "1985 Mode".
const KONAMI = [
  'arrowup', 'arrowup', 'arrowdown', 'arrowdown',
  'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a',
];
let konamiBuf = [];
window.addEventListener('keydown', (e) => {
  konamiBuf.push(e.key.toLowerCase());
  if (konamiBuf.length > KONAMI.length) konamiBuf.shift();
  if (konamiBuf.length === KONAMI.length && KONAMI.every((k, i) => konamiBuf[i] === k)) {
    konamiBuf = [];
    const on = document.getElementById('app').classList.toggle('retro-1985');
    toast(on ? '▚ 1985 MODE ▞' : 'Back to the future ⏩');
    audio.deliver(true);
  }
});

// Current campaign position; advances on a completed shift.
let levelIndex = 0;
function currentLevel() {
  return LEVELS[Math.min(levelIndex, LEVELS.length - 1)];
}
// Loadout shows a one-line neighborhood blurb derived from the level config.
function levelBlurb(lvl) {
  const sides = lvl.deliverSide == null ? 'BOTH sides' : 'one side (glowing green porches)';
  return `${lvl.name} · deliver to ${sides} · ${lvl.timeLimit}s`;
}

// --- tiny screen manager -------------------------------------------------
let current = null;
function show(node) {
  if (current) current.remove();
  current = node;
  if (node) uiRoot.appendChild(node);
}

function toMenu() {
  hud.unmount();
  profile = loadProfile();
  show(MainMenu({ profile, onStart: toLoadout, onUpgrades: toShop, onLeaderboard: toLeaderboard }));
}

function showSummary(result, rank, campaignComplete) {
  show(
    Summary({
      result,
      levelName: currentLevel().name,
      campaignComplete,
      rank,
      onNext: toLoadout,
      onUpgrades: toShop,
      onLeaderboard: () => toLeaderboard(() => showSummary(result, rank, campaignComplete)),
      onQuit: toMenu,
    })
  );
}

function toLeaderboard(back) {
  // Guard against being wired directly as an onclick (which passes the event).
  const onBack = typeof back === 'function' ? back : toMenu;
  show(
    Leaderboard({
      profile,
      onSaveName: (name) => {
        profile.name = name;
        saveProfile(profile);
      },
      onBack,
    })
  );
}

function toShop() {
  const buy = (id) => {
    const u = UPGRADES.find((x) => x.id === id);
    const level = profile.upgrades[id] || 0;
    const cost = upgradeCost(u, level);
    if (level >= u.max || profile.tips < cost) return;
    profile.tips -= cost;
    profile.upgrades[id] = level + 1;
    saveProfile(profile);
    Shop.refresh(node, profile, buy, toMenu);
  };
  const node = Shop({ profile, onBuy: buy, onBack: toMenu });
  show(node);
}

function toLoadout() {
  const lvl = currentLevel();
  show(
    Loadout({
      profile,
      shift: { ...lvl, neighborhood: levelBlurb(lvl) },
      onBack: toMenu,
      onConfirm: (vehicleId) => {
        profile.selectedVehicle = vehicleId;
        saveProfile(profile);
        startShift(vehicleId);
      },
    })
  );
}

function startShift(vehicleId) {
  show(null); // clear menu; canvas + HUD take over
  hud.mount();
  if (isTouch) touch.mount();
  audio.init(); // this call chain originates from a click (autoplay-safe)
  audio.startMusic();
  if (currentLevel().invertSteer) setTimeout(() => toast('⟲ CONTROLS MIRRORED!'), 400);
  game.start(vehicleId, currentLevel(), profile.upgrades, {
    onHud: (s) => hud.update(s),
    onEvent: (ev) => {
      if (ev.shake) hud.shake();
      const pos =
        ev.atScreen ??
        (ev.world ? game.porchScreenPos : { x: innerWidth / 2, y: innerHeight * 0.4 });
      hud.float(ev.text, ev.type, pos.x, pos.y);
    },
    onComplete: (result) => {
      audio.stopMusic();
      const playedLevel = currentLevel().name; // capture before advancing
      // Tips can go negative on paper, but never claw back the saved balance.
      profile.tips += Math.max(0, Math.round(result.net));
      profile.starRating = result.stars;
      // Submit the shift score to the local leaderboard.
      const rank = submitScore({
        name: profile.name,
        score: result.score,
        level: playedLevel,
        delivered: result.delivered,
        date: Date.now(),
      });
      // Advance the campaign only on a successful shift.
      const isLast = levelIndex >= LEVELS.length - 1;
      if (result.success && !isLast) levelIndex++;
      saveProfile(profile);
      hud.unmount();
      touch.unmount();
      showSummary(result, rank, result.success && isLast);
    },
  });
}

toMenu();

// Debug/harness handle (window.__game.debug). Dead-code-eliminated from the
// production bundle: neither condition can be true in a normal `vite build`.
if (import.meta.env.DEV || import.meta.env.MODE === 'harness') {
  import('./core/Debug.js').then(({ installDebug }) =>
    installDebug({
      game,
      audio,
      flow: {
        startLevel(index, vehicleId) {
          levelIndex = index;
          startShift(vehicleId);
        },
        toMenu,
        toLoadout,
        toShop,
        toLeaderboard,
        setPaused,
      },
    })
  );
}
