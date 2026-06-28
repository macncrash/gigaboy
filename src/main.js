import './style.css';
import { Game } from './game/Game.js';
import { Hud } from './ui/Hud.js';
import { MainMenu } from './ui/screens/MainMenu.js';
import { Loadout } from './ui/screens/Loadout.js';
import { Summary } from './ui/screens/Summary.js';
import { Shop } from './ui/screens/Shop.js';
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
if (import.meta.env.DEV) window.__game = game; // dev-only debug handle
let profile = loadProfile();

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
  show(MainMenu({ profile, onStart: toLoadout, onUpgrades: toShop }));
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
  audio.init(); // this call chain originates from a click (autoplay-safe)
  audio.startMusic();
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
      // Tips can go negative on paper, but never claw back the saved balance.
      profile.tips += Math.max(0, Math.round(result.net));
      profile.starRating = result.stars;
      // Advance the campaign only on a successful shift.
      const isLast = levelIndex >= LEVELS.length - 1;
      if (result.success && !isLast) levelIndex++;
      saveProfile(profile);
      hud.unmount();
      show(
        Summary({
          result,
          levelName: currentLevel().name,
          campaignComplete: result.success && isLast,
          onNext: toLoadout,
          onUpgrades: toShop,
          onQuit: toMenu,
        })
      );
    },
  });
}

toMenu();
