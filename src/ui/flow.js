// Screen flow: title -> route map / garage -> shift -> front page, plus the
// pause card, settings, toasts, global hotkeys (pause, music, volume, mute,
// camera), menu keyboard navigation and the Konami easter egg. Owns the
// campaign position (persisted in profile.levelIndex) and drives the live
// attract street behind the menus (game/Attract.js).
//
// G: the player profile (name entry on the first Start Shift, permanent
// courier ID), the Controls page (from the front page and the pause card;
// controller layout saved in profile.controls and applied to input.pad),
// local high scores per street and per campaign run (data/leaderboard.js),
// and the online scoreboard client (online/ScoreClient.js) — which does
// nothing at all while features.onlineScores is off. Hints everywhere follow
// the device in hand (input/device.js, input/hints.js). #app carries
// cam-iso / cam-chase for the camera mode.
//
// Screens are plain DOM (.screen) built by ui/screens/*; every actionable
// element is a real <button>/<input>, and focus order is DOM order. A
// controller layer can drive focus with `flow.focusMove(±1)`, `flow.back()`
// and `flow.activate()` (the same functions the keyboard uses here).
import { Hud } from './Hud.js';
import { TouchControls } from './TouchControls.js';
import { CameraDirector } from '../render/camera/CameraDirector.js';
import { bindUi } from './bindings.js';
import { MainMenu } from './screens/MainMenu.js';
import { RouteMap } from './screens/RouteMap.js';
import { Loadout } from './screens/Loadout.js';
import { Summary } from './screens/Summary.js';
import { Shop } from './screens/Shop.js';
import { Leaderboard } from './screens/Leaderboard.js';
import { Settings } from './screens/Settings.js';
import { Controls } from './screens/Controls.js';
import { NameEntry } from './screens/NameEntry.js';
import { recordCampaign, recordLevelScore, startsNewRun } from '../data/leaderboard.js';
import { loadProfile, saveProfile } from '../data/profile.js';
import { device } from '../input/device.js';
import { hint } from '../input/hints.js';
import { ScoreClient } from '../online/ScoreClient.js';
import { UPGRADES, upgradeCost, upgradeBonuses } from '../data/upgrades.js';
import { LEVELS } from '../data/levels.js';
import { getVehicle } from '../data/vehicles.js';
import { isTyping } from '../game/Input.js';
import { Attract } from '../game/Attract.js';
import { EV } from '../core/events.js';
import { icon } from './gazette/icons.js';
import { esc, installPaperDefs, streetName } from './gazette/paper.js';
import { records, recordShift } from './gazette/records.js';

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
const FOCUSABLE = 'button:not([disabled]), input:not([disabled])';

export function mountFlow({ game, audio, uiRoot, appEl }) {
  installPaperDefs();
  const hud = new Hud(uiRoot);
  let profile = loadProfile();
  records(profile);
  saveProfile(profile);
  // The device in hand drives every hint; the controller gets the saved layout.
  device.attach(game.input);
  const applyControls = () => game.input.pad?.configure?.(profile.controls);
  applyControls();
  // The online scoreboard: inert unless features.onlineScores is on and a server is configured.
  const online = new ScoreClient();
  bindUi(game.bus, {
    hud,
    project: (v) => game.worldToScreen(v),
    aim: () => game.porchScreenPos,
  });

  // The chase camera is the default; a player's own choice (C, the touch
  // CAM button or Settings) is remembered in `cameraPick`.
  game.cameras.set(profile.cameraPick || CameraDirector.preferredMode(), { instant: true });
  const camClass = (m) => {
    appEl.classList.toggle('cam-iso', m === 'iso');
    appEl.classList.toggle('cam-chase', m !== 'iso');
  };
  camClass(game.cameras.mode);
  game.bus.on(EV.CAMERA_MODE, (e) => camClass(e?.mode || game.cameras.mode));

  // On-screen touch controls (mobile). Shown only on touch devices; the game
  // reads their state through Input. Keyboard/mouse still work everywhere.
  const isTouch =
    (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ||
    navigator.maxTouchPoints > 0 ||
    'ontouchstart' in window;
  const touch = new TouchControls(uiRoot);
  game.input.touch = touch;
  touch.onThrow = () => game.input.onThrow?.();
  touch.onPause = () => (pauseSub ? back() : setPaused(!game.paused));
  appEl.classList.toggle('is-touch', isTouch);

  // ---- the live street behind the menus -----------------------------------
  const attract = new Attract(game);
  game.attract = attract;
  const dip = document.createElement('div');
  dip.className = 'gz-dip';
  dip.setAttribute('aria-hidden', 'true');
  appEl.insertBefore(dip, uiRoot);
  attract.onCut = () => {
    dip.classList.remove('on');
    void dip.offsetWidth;
    dip.classList.add('on');
  };

  // ---- settings (kept on the profile, applied at boot) ---------------------
  // boot: the first call. Only then may Quality "auto" put the detected tier
  // back; later calls (any settings change) must not undo an automatic
  // step-down the frame-time governor made meanwhile (changeSetting applies
  // a change of Quality itself).
  function applySettings({ boot = false } = {}) {
    const s = records(profile).settings;
    audio.volume = Math.max(0, Math.min(1, +s.volume || 0));
    safe(() => audio.setMuted(!!s.muted));
    if (Number.isInteger(s.track) && audio.tracks?.length) {
      audio.trackIndex = ((s.track % audio.tracks.length) + audio.tracks.length) % audio.tracks.length;
      audio.tempo = audio.tracks[audio.trackIndex].tempo;
    }
    if (s.quality && s.quality !== 'auto') safe(() => game.quality.set(s.quality));
    else if (boot && s.quality === 'auto' && game.quality.detected && game.quality.tier !== game.quality.detected) safe(() => game.quality.set(game.quality.detected));
    attract.reduceMotion = !!s.reduceMotion;
    game.reduceMotion = !!s.reduceMotion; // read by presentation code that honours it (see B5 contract requests)
    appEl.classList.toggle('reduce-motion', !!s.reduceMotion);
  }
  applySettings({ boot: true });

  function settingsState() {
    const s = records(profile).settings;
    return {
      muted: !!audio.muted,
      volume: audio.volume,
      track: audio.tracks?.[audio.trackIndex]?.name || '',
      camera: profile.cameraPick || 'auto',
      quality: s.quality || 'auto',
      tier: game.quality.tier,
      reduceMotion: !!s.reduceMotion,
      touch: isTouch,
    };
  }

  function changeSetting(key, value) {
    const s = records(profile).settings;
    if (key === 'muted') {
      s.muted = !!value;
      audio.setMuted(s.muted);
    } else if (key === 'volume') {
      s.volume = value;
      audio.volume = value;
      if (value > 0 && audio.muted) {
        s.muted = false;
        audio.setMuted(false);
      } else audio.setMuted(audio.muted);
    } else if (key === 'track') {
      audio.nextTrack();
      s.track = audio.trackIndex;
    } else if (key === 'camera') {
      profile.cameraPick = value === 'auto' ? null : value;
      game.cameras.set(profile.cameraPick || CameraDirector.preferredMode(), { instant: true });
    } else if (key === 'quality') {
      s.quality = value;
      safe(() => game.quality.set(value === 'auto' ? game.quality.detected || 'high' : value));
    } else if (key === 'reduceMotion') {
      s.reduceMotion = !!value;
    }
    saveProfile(profile);
    applySettings();
    return settingsState();
  }

  // ---- shift chronicle (for the front page) --------------------------------
  let chronicle = null;
  const newChronicle = () => ({ windows: 0, mailbox: 0, hits: {}, knockdowns: 0, fatalKind: null });
  game.bus.on(EV.SHIFT_START, () => (chronicle = newChronicle()));
  game.bus.on(EV.DELIVERY, (e) => {
    if (!chronicle) return;
    if (e?.result === 'window') chronicle.windows++;
    else if (e?.result === 'bonus') chronicle.mailbox++;
  });
  game.bus.on(EV.HAZARD_HIT, (e) => {
    if (!chronicle || !e) return;
    if (e.outcome === 'damage' || e.outcome === 'knockdown' || e.outcome === 'fatal') chronicle.hits[e.kind] = (chronicle.hits[e.kind] || 0) + 1;
    if (e.outcome === 'knockdown') chronicle.knockdowns++;
    if (e.outcome === 'fatal') chronicle.fatalKind = e.kind;
  });

  // ---- transient toast (music / volume / camera) ---------------------------
  let toastEl = null;
  let toastTimer = null;
  function toast(text, glyph = '') {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      uiRoot.appendChild(toastEl);
    }
    toastEl.innerHTML = `${glyph ? icon(glyph) : ''}<span>${esc(text)}</span>`;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1300);
  }

  // ---- pause card (Esc, Cmd/Ctrl+P, the touch pause button, or the page hidden)
  // Everything on the card is a button, so a touch player never needs a key.
  let pauseEl = null;
  function setPaused(p) {
    if (!game.running) return;
    if (p) {
      game.pause();
      game.input?.release?.(); // nothing stays held across the pause card
      if (audio.suspend) audio.suspend();
      else audio.stopMusic();
      if (!pauseEl) {
        pauseEl = document.createElement('div');
        pauseEl.className = 'pause-overlay';
        uiRoot.appendChild(pauseEl);
      }
      const keys = pauseKeys();
      const lvl = currentLevel();
      pauseEl.innerHTML = `<div class="pause-card gz-paper" role="dialog" aria-modal="true" aria-labelledby="gz-pause-title">
          <p class="gz-kicker">${icon('pause')}<span>Stop the presses</span></p>
          <h2 id="gz-pause-title">Paused</h2>
          <p class="pause-where">${esc(streetName(lvl.name))} · ${esc(getVehicle(profile.selectedVehicle).driver)}</p>
          <button type="button" class="gz-btn primary" data-act="resume"><span class="gz-btn-kicker">Back on the bike</span><span class="gz-btn-label">Resume</span>${icon('play', 'gz-btn-ico')}</button>
          <div class="pause-row">
            <button type="button" class="gz-chip" data-act="mute">${icon(audio.muted ? 'mute' : 'sound')}<span>${audio.muted ? 'Sound: off' : 'Sound: on'}</span></button>
            <button type="button" class="gz-chip" data-act="music">${icon('music')}<span>Next track</span></button>
            <button type="button" class="gz-chip" data-act="camera">${icon('camera')}<span>${game.cameras.mode === 'chase' ? 'Camera: chase' : 'Camera: iso'}</span></button>
          </div>
          <div class="pause-row">
            <button type="button" class="gz-chip" data-act="controls">${icon('pad')}<span>Controls</span></button>
            <button type="button" class="gz-chip quiet" data-act="quit">${icon('back')}<span>Quit to menu</span></button>
          </div>
          <p class="pause-keys" data-pause-keys>${keys}</p>
        </div>`;
      const q = (a) => pauseEl.querySelector(`[data-act="${a}"]`);
      q('resume').onclick = () => setPaused(false);
      q('mute').onclick = (e) => {
        const m = audio.toggleMute();
        records(profile).settings.muted = m;
        saveProfile(profile);
        e.currentTarget.innerHTML = `${icon(m ? 'mute' : 'sound')}<span>${m ? 'Sound: off' : 'Sound: on'}</span>`;
      };
      q('music').onclick = (e) => {
        const name = audio.nextTrack();
        records(profile).settings.track = audio.trackIndex;
        saveProfile(profile);
        e.currentTarget.innerHTML = `${icon('music')}<span>${esc(name)}</span>`;
      };
      q('camera').onclick = (e) => {
        profile.cameraPick = game.cameras.toggle();
        saveProfile(profile);
        e.currentTarget.innerHTML = `${icon('camera')}<span>${profile.cameraPick === 'chase' ? 'Camera: chase' : 'Camera: iso'}</span>`;
      };
      q('quit').onclick = quitShift;
      q('controls').onclick = pauseControls;
      pauseEl.style.display = 'flex';
      q('resume').focus({ preventScroll: true });
    } else {
      game.resume();
      audio.resume?.();
      safe(() => audio.startMusic());
      if (pauseEl) pauseEl.style.display = 'none';
    }
  }
  const pauseOpen = () => !!pauseEl && pauseEl.style.display !== 'none';

  // The pause card's key line, for the device in hand (empty on touch: it is all buttons).
  function pauseKeys() {
    if (device.isTouch) return '';
    if (device.isPad) return `<span>${hint('pause')} resume</span><span>${hint('back')} resume</span><span>${hint('music')} music</span><span>${hint('mute')} mute</span>`;
    return `<span>${hint('pause')} resume</span><span>${hint('music')} music</span><span>+/− volume</span><span>${hint('mute')} mute</span><span>${hint('camera')} camera</span>`;
  }
  device.onChange(() => {
    const k = pauseEl?.querySelector('[data-pause-keys]');
    if (k) k.innerHTML = pauseKeys();
  });

  // Controls from the pause card: the card steps aside (the shift stays
  // paused); Back brings it back with the highlight on Controls.
  let pauseSub = false;
  function pauseControls() {
    if (!pauseEl) return;
    pauseSub = true;
    pauseEl.style.display = 'none';
    show(controlsPage(() => {
      pauseSub = false;
      show(null);
      if (game.running) {
        pauseEl.style.display = 'flex';
        pauseEl.querySelector('[data-act="controls"]')?.focus({ preventScroll: true });
      }
    }), { live: false });
  }

  // Leave a shift from the pause card: nothing is paid or recorded.
  function quitShift() {
    pauseSub = false;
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

  // ---- menu focus (keyboard now, a controller package later) ---------------
  const focusables = () => {
    const scope = pauseOpen() ? pauseEl : current;
    return scope ? [...scope.querySelectorAll(FOCUSABLE)].filter((b) => b.offsetParent !== null) : [];
  };
  function focusMove(dir) {
    const list = focusables();
    if (!list.length) return null;
    const i = list.indexOf(document.activeElement);
    const next = list[i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length];
    next.focus();
    next.scrollIntoView?.({ block: 'nearest' });
    return next;
  }
  function back() {
    if (pauseOpen()) return setPaused(false);
    const b = current?.querySelector('[data-act="back"], [data-act="quit"]');
    if (b && !b.disabled) b.click();
  }
  function activate() {
    const a = document.activeElement;
    if (a && a.tagName === 'BUTTON' && uiRoot.contains(a)) a.click();
  }

  // Global hotkeys: mute, music switch, volume, pause, camera. Never while the
  // player is typing (e.g. their leaderboard handle).
  window.addEventListener('keydown', (e) => {
    if (isTyping(e)) {
      if (e.key === 'Escape') e.target.blur?.();
      return;
    }
    const k = e.key;
    const inMenus = !game.running || pauseOpen() || pauseSub;
    if (((e.metaKey || e.ctrlKey) && k.toLowerCase() === 'p') || (k === 'Escape' && game.running)) {
      e.preventDefault();
      if (pauseSub) return void back();
      if (game.running) setPaused(!game.paused);
      return;
    }
    if (inMenus) {
      if (k === 'ArrowDown' || k === 'ArrowRight') {
        e.preventDefault();
        return void focusMove(1);
      }
      if (k === 'ArrowUp' || k === 'ArrowLeft') {
        e.preventDefault();
        return void focusMove(-1);
      }
      if (k === 'Escape' || k === 'Backspace') {
        e.preventDefault();
        return void back();
      }
    }
    // Tab moves focus in menus; in play it switches the music.
    if (k === 'Tab' && game.running && !pauseOpen() && !pauseSub) {
      e.preventDefault();
      toast(audio.nextTrack(), 'music');
      return;
    }
    if (k === '+' || k === '=') {
      toast(`Volume ${audio.volumeUp()}%`, 'sound');
      records(profile).settings.volume = audio.volume;
      records(profile).settings.muted = false;
      saveProfile(profile);
      return;
    }
    if (k === '-' || k === '_') {
      toast(`Volume ${audio.volumeDown()}%`, 'sound');
      records(profile).settings.volume = audio.volume;
      saveProfile(profile);
      return;
    }
    if (k.toLowerCase() === 'm') {
      const m = audio.toggleMute();
      records(profile).settings.muted = m;
      saveProfile(profile);
      toast(m ? 'Muted' : 'Sound on', m ? 'mute' : 'sound');
      return;
    }
    if (k.toLowerCase() === 'c' && !(e.metaKey || e.ctrlKey || e.altKey) && game.running && !pauseSub) {
      profile.cameraPick = game.cameras.toggle();
      saveProfile(profile);
      toast(`${profile.cameraPick === 'chase' ? 'Chase' : 'Isometric'} camera`, 'camera');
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
      toast(on ? '1985 mode' : 'Back to the future', 'clock');
      audio.deliver(true);
    }
  });

  // Campaign position; advances on a completed shift and survives reloads.
  const clampLevel = (i) => Math.max(0, Math.min(i | 0, LEVELS.length - 1));
  let levelIndex = clampLevel(profile.levelIndex ?? 0);
  const currentLevel = () => LEVELS[levelIndex];

  // ---- tiny screen manager -------------------------------------------------
  let current = null;
  let frozen = false; // the summary shows the shift's last frame (no attract)
  function show(node, { live = true, focus = true } = {}) {
    if (current) {
      safe(() => current.unmount?.());
      current.remove();
    }
    current = node;
    attract.showroom(null);
    appEl.classList.remove('gz-fail', 'gz-frozen');
    frozen = !live && !!node;
    if (node) {
      uiRoot.appendChild(node);
      if (live && !game.running) attract.start(currentLevel(), profile.selectedVehicle);
      if (frozen) appEl.classList.add('gz-frozen');
      node.mountViews?.();
      appEl.classList.toggle('gz-menu', true);
      reframe();
      if (focus) {
        const first =
          (typeof focus === 'string' && node.querySelector(focus)) ||
          node.focusFirst?.() ||
          node.querySelector('.primary:not([disabled])') ||
          node.querySelector(FOCUSABLE);
        first?.focus({ preventScroll: true });
      }
    } else appEl.classList.remove('gz-menu');
  }

  // Put the live street's subject in the middle of the page's photo area.
  function reframe() {
    const photo = current?.querySelector('.gz-photo');
    if (!photo || frozen) return attract.frame(0, 0);
    const r = photo.getBoundingClientRect();
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (r.width < 40 || r.height < 40) return attract.frame(0, 0);
    const top = Math.max(r.top, 0);
    const bottom = Math.min(r.bottom, H);
    if (bottom - top < 40) return attract.frame(0, 0);
    const clamp = (v) => Math.max(-0.32, Math.min(0.32, v));
    attract.frame(clamp((r.left + r.width / 2) / W - 0.5), clamp((top + bottom) / 2 / H - 0.5));
  }
  window.addEventListener('resize', () => {
    if (frozen && !game.running) game.render(); // a resize clears the canvas: redraw the shift's last frame
    requestAnimationFrame(reframe);
  });

  // Back on the front page, the highlight returns to the item you left from.
  let menuFrom = null;
  const from = (act, fn) => (...a) => {
    menuFrom = act;
    return fn(...a);
  };
  function toMenu() {
    hud.unmount();
    profile = loadProfile();
    const gz = records(profile);
    const focusSel = menuFrom ? `[data-act="${menuFrom}"]` : true;
    menuFrom = null;
    show(
      MainMenu({
        profile,
        level: currentLevel(),
        levelIndex,
        levelCount: LEVELS.length,
        reached: gz.reached,
        best: gz.best[levelIndex] || null,
        vehicle: getVehicle(profile.selectedVehicle),
        onStart: from('start', () => (profile.named ? toLoadout() : toName({ first: true, next: toLoadout }))),
        onRoute: from('route', toRoute),
        onUpgrades: from('upgrades', toShop),
        onLeaderboard: from('leaderboard', () => toLeaderboard()),
        onSettings: from('settings', toSettings),
        onControls: from('controls', () => toControls()),
      }),
      { focus: focusSel }
    );
  }

  // ---- G: name entry, controls ------------------------------------------------
  function toName({ first = false, next = toMenu, back = toMenu } = {}) {
    show(
      NameEntry({
        profile,
        first,
        onDone: (name) => {
          profile.name = name;
          profile.named = true;
          saveProfile(profile);
          next();
        },
        onBack: back,
      })
    );
  }

  function controlsPage(onBack) {
    return Controls({
      pad: game.input.pad,
      controls: profile.controls,
      scheme: device.scheme,
      onChange: (c) => {
        profile.controls = c;
        saveProfile(profile);
        applyControls();
      },
      onBack,
    });
  }

  function toControls(back = toMenu) {
    show(controlsPage(back));
  }

  let previewTimer = 0;
  function toRoute() {
    const gz = records(profile);
    show(
      RouteMap({
        levels: LEVELS,
        levelIndex,
        reached: gz.reached,
        best: gz.best,
        onPreview: (i) => {
          clearTimeout(previewTimer);
          previewTimer = setTimeout(() => {
            if (current?.dataset.screen === 'route') attract.start(LEVELS[i], profile.selectedVehicle);
          }, 380);
        },
        onPick: (i) => {
          clearTimeout(previewTimer);
          levelIndex = clampLevel(i);
          profile.levelIndex = levelIndex;
          saveProfile(profile);
          toLoadout();
        },
        onBack: () => {
          clearTimeout(previewTimer);
          toMenu();
        },
      })
    );
    const cur = current.querySelector(`.gz-stop[data-i="${levelIndex}"]`);
    cur?.focus({ preventScroll: true });
    cur?.scrollIntoView?.({ block: 'nearest' });
  }

  function showSummary(result, rank, campaignComplete, extra) {
    show(
      Summary({
        result,
        level: extra.level,
        levelIndex: extra.levelIndex,
        vehicle: getVehicle(extra.vehicleId),
        chronicle: extra.chronicle,
        newBest: extra.newBest,
        records: extra.records,
        online: extra.online,
        issue: extra.issue,
        campaignComplete,
        rank,
        onNext: toLoadout,
        onUpgrades: toShop,
        onLeaderboard: () => toLeaderboard(() => showSummary(result, rank, campaignComplete, { ...extra, live: true }), extra.levelIndex),
        onQuit: toMenu,
      }),
      { live: !!extra.live }
    );
    if (!result.success && !extra.live) appEl.classList.add('gz-fail');
  }

  let lastPlayed = null; // the street of the last finished shift: the standings open on it
  function toLeaderboard(back, board = lastPlayed ?? levelIndex) {
    // Guard against being wired directly as an onclick (which passes the event).
    const onBack = typeof back === 'function' ? back : toMenu;
    const again = () => toLeaderboard(onBack, board);
    show(
      Leaderboard({
        profile,
        levels: LEVELS,
        board,
        online: online.enabled ? online : null,
        onEditName: () => toName({ next: again, back: again }),
        onBack,
      })
    );
  }

  function toSettings() {
    show(Settings({ state: settingsState(), onChange: changeSetting, onBack: toMenu }));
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
        shift: lvl,
        levelIndex,
        bagBonus: upgradeBonuses(profile.upgrades).ammoBonus,
        onBack: toMenu,
        onSelect: (id) => attract.setVehicle(id),
        onViews: (list) => attract.showroom(list),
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
    card.className = 'screen starting gz';
    card.innerHTML = `<div class="starting-card gz-paper" role="status">
        <p class="gz-kicker">${icon('clock')}<span>Level ${levelIndex + 1} · ${esc(streetName(currentLevel().name))}</span></p>
        <div class="starting-text">Clocking in…</div>
        <div class="gz-press" aria-hidden="true"><i></i><i></i><i></i></div>
      </div>`;
    show(card, { focus: false });
    requestAnimationFrame(() => requestAnimationFrame(() => startShift(vehicleId)));
  }

  function startShift(vehicleId) {
    clearTimeout(previewTimer);
    attract.stop(); // (Game.start stops it too) — nothing of the menu scene survives into play
    show(null); // clear menu; canvas + HUD take over
    hud.mount();
    if (isTouch) touch.mount();
    // Audio is optional: a browser that refuses it still gets a shift.
    safe(() => audio.init()); // this call chain originates from a click (autoplay-safe)
    safe(() => audio.startMusic());
    if (currentLevel().invertSteer) setTimeout(() => hud.toast('CONTROLS MIRRORED', 'power', { icon: icon('mirror'), key: 'mirror', life: 2600 }), 400);
    const playedIndex = levelIndex;
    const newRun = safe(() => startsNewRun(profile, playedIndex)) ?? true; // a bad save starts a new run, never a blank screen
    safe(() => online.startRun(playedIndex + 1)); // a ticket for this street (nothing happens while the feature is off)
    game.start(vehicleId, currentLevel(), profile.upgrades, {
      onHud: (s) => hud.update(s),
      onComplete: (result) => {
        audio.stopMusic();
        const playedLevel = LEVELS[playedIndex]; // capture before advancing
        // Tips can go negative on paper, but never claw back the saved balance.
        profile.tips += Math.max(0, Math.round(result.net));
        profile.starRating = result.stars;
        // Local high scores: the street's top 10 and the campaign run. A run that scored nothing does not go on the board.
        const ride = getVehicle(vehicleId);
        const lvlRec =
          result.score > 0
            ? safe(() =>
                recordLevelScore(playedIndex, {
                  name: profile.name,
                  id: profile.id,
                  score: result.score,
                  stars: result.stars,
                  vehicle: ride?.id || vehicleId,
                  delivered: result.delivered,
                  success: !!result.success,
                  date: Date.now(),
                })
              )
            : null;
        lastPlayed = playedIndex;
        const campRec = safe(() => recordCampaign(profile, playedIndex, result, { vehicle: ride?.id || vehicleId, newRun }));
        const rank = lvlRec ? lvlRec.rank : null;
        const { newBest } = recordShift(profile, playedIndex, result, { levels: LEVELS.length });
        // Advance the campaign only on a successful shift.
        const isLast = levelIndex >= LEVELS.length - 1;
        if (result.success && !isLast) levelIndex++;
        profile.levelIndex = levelIndex;
        saveProfile(profile);
        hud.unmount();
        touch.unmount();
        showSummary(result, rank, result.success && isLast, {
          level: playedLevel,
          levelIndex: playedIndex,
          vehicleId,
          chronicle: chronicle || newChronicle(),
          newBest,
          records: { level: lvlRec, campaign: campRec },
          online: online.enabled ? { client: online, stage: playedIndex + 1, score: result.score, profile, memo: {} } : null,
          issue: records(profile).issue,
        });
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
    toRoute,
    toShop,
    toLeaderboard,
    toSettings,
    toControls,
    toName,
    online,
    device,
    attract,
    // Focus driving for keyboard / controller layers.
    focusMove,
    back,
    activate,
    get screen() {
      return pauseOpen() ? 'pause' : current?.dataset.screen || (game.running ? 'play' : null);
    },
    // Harness: jump straight into a level (0-based index).
    startLevel(index, vehicleId = profile.selectedVehicle) {
      levelIndex = clampLevel(index);
      startShift(vehicleId);
    },
  };
}
