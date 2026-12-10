// Screen flow: menus -> loadout -> shift -> summary, plus the pause overlay,
// toasts, global hotkeys (pause, music, volume, mute, camera) and the Konami
// easter egg. Owns the campaign position (persisted in profile.levelIndex).
import { Hud } from './Hud.js';
import { TouchControls } from './TouchControls.js';
import { CameraDirector } from '../render/camera/CameraDirector.js';
import { bindUi } from './bindings.js';
import { MainMenu } from './screens/MainMenu.js';
import { Loadout } from './screens/Loadout.js';
import { Summary } from './screens/Summary.js';
import { Shop } from './screens/Shop.js';
import { Leaderboard } from './screens/Leaderboard.js';
import { submitScore } from '../data/leaderboard.js';
import { loadProfile, saveProfile } from '../data/profile.js';
import { UPGRADES, upgradeCost } from '../data/upgrades.js';
import { LEVELS } from '../data/levels.js';
import { isTyping } from '../game/Input.js';
import { features } from '../game/features.js';

// Run fn, swallowing (and logging once) anything it throws: optional features
// such as audio must never stop the game.
function safe(fn) {
  try {
    return fn();
  } catch (e) {
    console.warn?.('[gigaboy]', e?.message || e);
    return undefined;
  }
}

const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];

export function mountFlow({ game, audio, uiRoot, appEl }) {
  const hud = new Hud(uiRoot);
  let profile = loadProfile();
  bindUi(game.bus, {
    hud,
    project: (v) => game.worldToScreen(v),
    aim: () => game.porchScreenPos,
  });

  // The chase camera is the default; a player's own choice (C or the touch
  // CAM button) is remembered. `cameraPick` replaces the old `camera` field,
  // which every existing profile had saved as 'iso' without anyone choosing it.
  game.cameras.set(profile.cameraPick || CameraDirector.preferredMode(), { instant: true });

  // On-screen touch controls (mobile). Shown only on touch devices; the game
  // reads their state through Input. Keyboard/mouse still work everywhere.
  const isTouch =
    (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ||
    navigator.maxTouchPoints > 0 ||
    'ontouchstart' in window;
  const touch = new TouchControls(uiRoot);
  game.input.touch = touch;
  touch.onThrow = () => game.input.onThrow?.();
  touch.onPause = () => setPaused(!game.paused);
  appEl.classList.toggle('is-touch', isTouch);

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

  // --- pause overlay (Cmd/Ctrl+P, the touch ❚❚ button, or the page hidden) ---
  // Everything on the card is a button, so a touch player never needs a key.
  let pauseEl = null;
  function setPaused(p) {
    if (!game.running) return;
    if (p) {
      game.pause();
      if (audio.suspend) audio.suspend();
      else audio.stopMusic();
      if (!pauseEl) {
        pauseEl = document.createElement('div');
        pauseEl.className = 'pause-overlay';
        uiRoot.appendChild(pauseEl);
      }
      const keys = isTouch
        ? ''
        : '<p class="pause-keys">⌘/Ctrl + P resume · Tab music · +/- volume · M mute · C camera</p>';
      pauseEl.innerHTML = `<div class="pause-card">
          <h2>Paused</h2>
          ${keys}
          <button data-act="resume">Resume</button>
          <div class="pause-row">
            <button class="secondary" data-act="mute">${audio.muted ? 'Sound: off' : 'Sound: on'}</button>
            <button class="secondary" data-act="music">Music ▸</button>
          </div>
          <button class="secondary" data-act="quit">Quit to menu</button>
        </div>`;
      pauseEl.querySelector('[data-act="resume"]').onclick = () => setPaused(false);
      pauseEl.querySelector('[data-act="mute"]').onclick = (e) => {
        e.currentTarget.textContent = audio.toggleMute() ? 'Sound: off' : 'Sound: on';
      };
      pauseEl.querySelector('[data-act="music"]').onclick = (e) => {
        e.currentTarget.textContent = `♪ ${audio.nextTrack()}`;
      };
      pauseEl.querySelector('[data-act="quit"]').onclick = quitShift;
      pauseEl.style.display = 'flex';
    } else {
      game.resume();
      audio.resume?.();
      safe(() => audio.startMusic());
      if (pauseEl) pauseEl.style.display = 'none';
    }
  }

  // Leave a shift from the pause card: nothing is paid or recorded.
  function quitShift() {
    if (pauseEl) pauseEl.style.display = 'none';
    audio.stopMusic();
    game.stop();
    touch.unmount();
    toMenu();
  }

  // The page going away (tab switch, app switch, screen lock, another window)
  // pauses a live shift and silences the audio; Resume brings it back. Not
  // while the harness is driving the clock (game.hold).
  const onHide = () => {
    if (game.running && !game.paused && !game.hold) setPaused(true);
    else if (!game.running || game.paused) audio.suspend?.();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onHide();
  });
  window.addEventListener('pagehide', onHide);
  window.addEventListener('blur', onHide);

  // Global hotkeys: mute, music switch, volume, pause, camera. Never while the
  // player is typing (e.g. their leaderboard handle).
  window.addEventListener('keydown', (e) => {
    if (isTyping(e)) return;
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
    if (k.toLowerCase() === 'm') {
      toast(audio.toggleMute() ? '🔇 Muted' : '🔊 Unmuted');
      return;
    }
    if (k.toLowerCase() === 'c' && !(e.metaKey || e.ctrlKey || e.altKey)) {
      profile.cameraPick = game.cameras.toggle();
      saveProfile(profile);
      toast(`🎥 ${profile.cameraPick === 'chase' ? 'Chase' : 'Isometric'} camera`);
    }
  });

  // Easter egg: the Konami code toggles a retro CRT "1985 Mode".
  let konamiBuf = [];
  window.addEventListener('keydown', (e) => {
    if (isTyping(e)) return;
    konamiBuf.push(e.key.toLowerCase());
    if (konamiBuf.length > KONAMI.length) konamiBuf.shift();
    if (konamiBuf.length === KONAMI.length && KONAMI.every((k, i) => konamiBuf[i] === k)) {
      konamiBuf = [];
      const on = appEl.classList.toggle('retro-1985');
      toast(on ? '▚ 1985 MODE ▞' : 'Back to the future ⏩');
      audio.deliver(true);
    }
  });

  // Campaign position; advances on a completed shift and survives reloads.
  const clampLevel = (i) => Math.max(0, Math.min(i | 0, LEVELS.length - 1));
  let levelIndex = clampLevel(profile.levelIndex ?? 0);
  const currentLevel = () => LEVELS[levelIndex];
  // Loadout shows a one-line neighborhood blurb derived from the level config.
  function levelBlurb(lvl) {
    const sides = lvl.deliverSide == null ? 'BOTH sides' : 'one side (glowing green porches)';
    return `${lvl.name} · deliver to ${sides} · ${lvl.timeLimit}s`;
  }

  // --- tiny screen manager -----------------------------------------------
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
          startShiftSoon(vehicleId);
        },
      })
    );
  }

  // From the Loadout button: show a "starting" state and let it paint before
  // the shift is built (a slow phone spends ~1 s building and compiling).
  function startShiftSoon(vehicleId) {
    safe(() => audio.init()); // inside the tap (autoplay-safe)
    const card = document.createElement('div');
    card.className = 'screen starting';
    card.innerHTML = `<div class="starting-text">Clocking in…</div>`;
    show(card);
    requestAnimationFrame(() => requestAnimationFrame(() => startShift(vehicleId)));
  }

  function startShift(vehicleId) {
    show(null); // clear menu; canvas + HUD take over
    hud.mount();
    if (isTouch) touch.mount();
    // Audio is optional: a browser that refuses it still gets a shift.
    safe(() => audio.init()); // this call chain originates from a click (autoplay-safe)
    safe(() => audio.startMusic());
    if (currentLevel().invertSteer) setTimeout(() => toast('⟲ CONTROLS MIRRORED!'), 400);
    game.start(vehicleId, currentLevel(), profile.upgrades, {
      onHud: (s) => hud.update(s),
      onComplete: (result) => {
        audio.stopMusic();
        const playedLevel = currentLevel().name; // capture before advancing
        // Tips can go negative on paper, but never claw back the saved balance.
        profile.tips += Math.max(0, Math.round(result.net));
        profile.starRating = result.stars;
        // A run that scored nothing does not go on the board.
        const rank =
          result.score > 0
            ? submitScore({
                name: profile.name,
                score: result.score,
                level: playedLevel,
                delivered: result.delivered,
                date: Date.now(),
              })
            : null;
        // Advance the campaign only on a successful shift.
        const isLast = levelIndex >= LEVELS.length - 1;
        if (result.success && !isLast) levelIndex++;
        profile.levelIndex = levelIndex;
        saveProfile(profile);
        hud.unmount();
        touch.unmount();
        showSummary(result, rank, result.success && isLast);
      },
    });
  }

  toMenu();

  return {
    hud,
    toast,
    setPaused,
    toMenu,
    toLoadout,
    toShop,
    toLeaderboard,
    // Harness: jump straight into a level (0-based index).
    startLevel(index, vehicleId = profile.selectedVehicle) {
      levelIndex = clampLevel(index);
      startShift(vehicleId);
    },
  };
}
