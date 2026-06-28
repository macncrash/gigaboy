import './style.css';
import { Game } from './game/Game.js';
import { Hud } from './ui/Hud.js';
import { MainMenu } from './ui/screens/MainMenu.js';
import { Loadout } from './ui/screens/Loadout.js';
import { Summary } from './ui/screens/Summary.js';
import { Shop } from './ui/screens/Shop.js';
import { loadProfile, saveProfile } from './data/profile.js';
import { UPGRADES, upgradeCost } from './data/upgrades.js';
import { AudioEngine } from './audio/AudioEngine.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');

const game = new Game(canvas);
const hud = new Hud(uiRoot);
const audio = new AudioEngine();
game.audio = audio;
if (import.meta.env.DEV) window.__game = game; // dev-only debug handle
let profile = loadProfile();

// 'M' toggles mute at any time.
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'm') audio.toggleMute();
});

// A single example shift. Later this comes from a campaign/level table.
// speedScale sets the level's difficulty: 1.0 is the base ride speed, so
// Level 1 (easy) runs at half pace to learn the controls.
const SHIFT = {
  neighborhood: 'Level 1 — Sleepy Cul-de-Sac (Easy) · only one side has houses to deliver to (look for glowing green porches)',
  item: 'Boba Teas',
  target: 8,
  speedScale: 0.5,
  deliverSide: 1, // Paperboy-style: only the right-hand houses need deliveries
  // Level 1 showcases the traffic roster; later levels add karen + ring + more.
  hazards: ['roomba', 'prius', 'amazon', 'minivan', 'cybertruck', 'drone'],
};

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
  show(
    Loadout({
      profile,
      shift: SHIFT,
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
  game.start(vehicleId, SHIFT, profile.upgrades, {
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
      // Persist rewards + rating between shifts.
      profile.tips += Math.max(0, Math.round(result.net));
      profile.starRating = result.stars;
      saveProfile(profile);
      hud.unmount();
      show(
        Summary({
          result,
          onNext: toLoadout,
          onQuit: toMenu,
        })
      );
    },
  });
}

toMenu();
