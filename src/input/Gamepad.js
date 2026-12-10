// Game controllers (PlayStation DualSense / DualShock, Xbox, anything the
// browser maps to the "standard" layout).
//
//   In a shift                              In menus / paused
//   left stick or D-pad   steer             stick or D-pad   move the highlight
//   Cross  (or R1, Square) throw            Cross            choose
//   R2 (or stick up)       boost            Circle           back / resume
//   L2 (or Circle, stick down) brake
//   Triangle               camera           Options          resume (when paused)
//   Options                pause
//   Create/Share           next music track        L3        mute
//
// Every in-shift action can be remapped (setBindings(); input/buttons.js has
// the actions and defaults; the Controls page saves them in the profile).
// Menus always use Cross to choose and Circle to go back. Buttons are
// labelled the way the connected pad labels them (labels(), buttons.glyph).
// The pad is polled; nothing here allocates per frame. Rumble is used when
// the pad and browser support it (and the player has it on) and is silently
// skipped otherwise.
//
// Extras for other screens:
//   capture(fn)      the next button pressed goes to fn(index) instead (press-to-bind)
//   [data-wheel]     a focused element with this attribute gets 'gb:wheel'
//                    events ({ dir: up|down|left|right|ok }) instead of moving
//                    focus: the name-entry letter wheel
//   window 'gb:device' { used, kind }   the pad was picked up / put down
import { B, DEFAULT_PAD, PAD_NAME, buttonMap, buttonText, cleanBindings, glyph, stickGlyph } from './buttons.js';

const DEAD = 0.28; // default stick deadzone (radial, rescaled so output starts at 0: a worn stick resting at 0.25 reads 0)
const USED = 0.5; // a stick deflection past this (or any button) means the pad is in hand
const TRIGGER = 0.25; // analog trigger threshold
const STICK_BTN = 0.7; // stick up/down acting as boost/brake
const REPEAT_FIRST = 360; // ms before a held direction repeats in menus
const REPEAT_NEXT = 140;


export function padKind(id = '') {
  if (/054c|dualsense|dualshock|playstation|sony/i.test(id)) return 'ps';
  if (/045e|xbox|xinput/i.test(id)) return 'xbox';
  return 'generic';
}

const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
const MENU_ROOTS = '.pause-overlay, .screen, [data-pad-menu]';
const BACK_TEXT = /^\s*(back|resume|close|cancel|not now|main menu)\b/i; // (not 'done': that is a choose)

const visible = (el) => {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.pointerEvents !== 'none';
};

export class GamepadInput {
  /** opts.active(): true while a shift is live and taking gameplay input. */
  constructor({ active = () => false, onThrow = () => {} } = {}) {
    this.active = active;
    this.onThrow = onThrow;
    this.connected = false;
    this.standard = true; // the browser maps it to the standard layout
    this.kind = 'generic';
    this.id = '';
    this.steer = 0;
    this.boost = false;
    this.brake = false;
    this.used = false; // the pad was the last device the player touched
    this.rumbleOn = true;
    this.dead = DEAD;
    this.bindings = { ...DEFAULT_PAD };
    this._map = buttonMap(this.bindings); // button index -> action id
    this._capture = null;
    this._index = -1;
    this._prev = new Array(18).fill(false);
    this._dir = null;
    this._dirAt = 0;
    this._lastRoot = null;
    this._raf = 0;
    this._offs = [];
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;

    const on = (t, type, fn) => {
      t.addEventListener(type, fn);
      this._offs.push(() => t.removeEventListener(type, fn));
    };
    on(window, 'gamepadconnected', (e) => this._connect(e.gamepad));
    on(window, 'gamepaddisconnected', (e) => {
      if (e.gamepad.index === this._index) this._disconnect();
    });
    // Any keyboard, mouse or touch input hands the highlight back to them.
    const other = () => this._setUsed(false);
    on(window, 'keydown', (e) => e.isTrusted && other());
    on(window, 'pointerdown', (e) => e.isTrusted && other());

    const loop = () => {
      this.poll();
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    for (const off of this._offs) off();
    this._offs.length = 0;
  }

  /** Text labels for the actions as bound now: { throw: '✕', boost: 'R2', ..., back, choose, name }. */
  labels() {
    const k = this.kind;
    const out = { name: PAD_NAME[k], back: buttonText(k, B.circle), choose: buttonText(k, B.cross) };
    for (const a of Object.keys(this.bindings)) out[a] = buttonText(k, this.bindings[a]);
    return out;
  }

  /** HTML glyph for an action ('throw', 'boost' ... or 'choose' / 'back'). */
  glyph(action) {
    const i = action === 'choose' ? B.cross : action === 'back' ? B.circle : this.bindings[action];
    return glyph(this.kind, i ?? B.cross);
  }

  /** Apply the player's settings: { pad: {action: button}, rumble, deadzone }. */
  configure({ pad, rumble, deadzone } = {}) {
    if (pad) this.setBindings(pad);
    if (rumble != null) this.rumbleOn = !!rumble;
    if (Number.isFinite(deadzone)) this.dead = Math.max(0.05, Math.min(0.5, deadzone));
  }

  setBindings(b) {
    this.bindings = cleanBindings(b);
    this._map = buttonMap(this.bindings);
  }

  /** Press-to-bind: the next fresh button press (not the D-pad) goes to fn(index). */
  capture(fn) {
    this._capture = fn;
  }

  cancelCapture() {
    this._capture = null;
  }

  // --- connection ------------------------------------------------------------

  _connect(gp) {
    if (!gp || this._index === gp.index) return;
    this._index = gp.index;
    this.connected = true;
    this.id = gp.id || '';
    this.kind = padKind(this.id);
    // A pad the browser does not map to the standard layout (e.g. a raw
    // DualSense in Firefox: Cross dead, Square acting as Cross, the D-pad on
    // a hat axis) would be misread: its buttons are ignored (the left stick
    // still steers) and the player is told why.
    this.standard = gp.mapping === 'standard' || gp.mapping == null; // (null: a simulated pad)
    this._prev.fill(true); // swallow whatever is held as it connects
    if (!this.standard) this._notice('Controller not recognised by this browser', 'Its buttons are ignored — try Chrome or Edge, or use keyboard / touch');
    else this._notice(`${PAD_NAME[this.kind]} connected`, this._layoutLine());
    window.dispatchEvent(new CustomEvent('gb:pad', { detail: { connected: true, kind: this.kind, id: this.id } }));
  }

  _disconnect() {
    const wasActive = this.active() && this.used;
    this._index = -1;
    this.connected = false;
    this.steer = 0;
    this.boost = this.brake = false;
    this._setUsed(false);
    this._notice('Controller disconnected', 'Keyboard and touch still work');
    window.dispatchEvent(new CustomEvent('gb:pad', { detail: { connected: false } }));
    if (wasActive && !this._menuRoot()) this._key('p', { ctrlKey: true }); // pause rather than ride on blind
  }

  _pad() {
    const pads = navigator.getGamepads?.();
    if (!pads) return null;
    let gp = this._index >= 0 ? pads[this._index] : null;
    if (gp && gp.connected) return gp;
    // No event yet (some browsers only report a pad once polled after a press).
    for (const p of pads) {
      if (p && p.connected && p.buttons?.length >= 4) {
        if (this._index !== p.index) this._connect(p);
        return p;
      }
    }
    if (this.connected) this._disconnect();
    return null;
  }

  // --- polling ----------------------------------------------------------------

  poll() {
    const gp = this._pad();
    if (!gp) return;
    const raw = this.standard === false;
    const btn = (i) => {
      if (raw) return false;
      const b = gp.buttons[i];
      return !!b && (b.pressed || b.value > 0.5);
    };
    const val = (i) => (raw ? 0 : gp.buttons[i]?.value ?? 0);
    const dead = this.dead;
    const ax = gp.axes[0] ?? 0;
    const ay = gp.axes[1] ?? 0;
    // Radial deadzone, rescaled: |stick| in [dead, 1] maps to [0, 1].
    const mag = Math.min(1, Math.hypot(ax, ay));
    const k = mag < dead ? 0 : (mag - dead) / (1 - dead) / (mag || 1);
    const x = ax * k;
    const y = ay * k;
    const left = btn(B.left);
    const right = btn(B.right);
    const up = btn(B.up);
    const down = btn(B.down);
    const steer = left || right ? (right ? 1 : 0) - (left ? 1 : 0) : Math.max(-1, Math.min(1, x));

    // Only a real deflection (or a button) counts as picking the pad up: a
    // drifting stick must not flip hints to pad glyphs or take over steering.
    let any = left || right || mag > USED;
    const edge = [];
    for (let i = 0; i < 18; i++) {
      const now = btn(i);
      if (now) any = true;
      if (now && !this._prev[i]) edge.push(i);
      this._prev[i] = now;
    }
    if (any) this._setUsed(true);

    // Press-to-bind (the Controls page): the first fresh press is the answer.
    if (this._capture) {
      const i = edge.find((b) => b < 12 || b > 15);
      this.steer = 0;
      this.boost = this.brake = false;
      if (i != null) {
        const fn = this._capture;
        this._capture = null;
        fn(i);
      }
      return;
    }

    const menu = this._menuRoot();
    const map = this._map;
    if (this.active() && !menu) {
      this.steer = steer;
      let boost = y < -STICK_BTN;
      let brake = y > STICK_BTN;
      for (let i = 0; i < 18; i++) {
        const a = map[i];
        if (a !== 'boost' && a !== 'brake') continue;
        if (btn(i) || val(i) > TRIGGER) {
          if (a === 'boost') boost = true;
          else brake = true;
        }
      }
      this.boost = boost;
      this.brake = brake;
      for (const i of edge) {
        const a = map[i];
        if (a === 'throw') this.onThrow();
        else if (a === 'camera') this._key('c');
        else if (a === 'pause') this._key('p', { ctrlKey: true });
        else if (a === 'music') this._key('Tab');
        else if (a === 'mute') this._key('m');
      }
      this._dir = null;
      this._lastRoot = null;
      return;
    }

    // Menus (and the pause card).
    this.steer = 0;
    this.boost = this.brake = false;
    // A new screen or the pause card came up: put the highlight on it.
    if (menu !== this._lastRoot) {
      this._lastRoot = menu;
      if (menu && this.used && !this._current(this._items(menu))) this._focus(menu.querySelector('[data-pad-default]') || this._items(menu)[0]);
    }
    const dir = up || y < -0.6 ? 'up' : down || y > 0.6 ? 'down' : left || x < -0.6 ? 'left' : right || x > 0.6 ? 'right' : null;
    const t = performance.now();
    if (dir !== this._dir) {
      this._dir = dir;
      this._dirAt = t + REPEAT_FIRST;
      if (dir) this._move(dir, menu);
    } else if (dir && t >= this._dirAt) {
      this._dirAt = t + REPEAT_NEXT;
      this._move(dir, menu);
    }
    const typing = isText(document.activeElement); // hotkeys never fire into a text field
    for (const i of edge) {
      if (i === B.cross) this._choose(menu);
      else if (i === B.circle) this._back(menu);
      else if (typing) continue;
      else if (map[i] === 'pause' && menu?.matches?.('.pause-overlay')) this._key('p', { ctrlKey: true });
      else if (map[i] === 'music') this._key('Tab');
      else if (map[i] === 'mute') this._key('m');
    }
  }

  // --- menus ------------------------------------------------------------------

  // The topmost visible menu surface, or null while riding.
  _menuRoot() {
    const roots = document.querySelectorAll(MENU_ROOTS);
    let top = null;
    for (const r of roots) {
      if (!visible(r)) continue;
      if (r.matches('.pause-overlay')) return r;
      top = r;
    }
    return top;
  }

  _items(root) {
    const out = [];
    for (const el of (root || document).querySelectorAll(FOCUSABLE)) {
      if (el.disabled || el.closest('.touch-controls, [data-pad-skip]') || !visible(el)) continue;
      out.push(el);
    }
    return out;
  }

  _current(items) {
    const a = document.activeElement;
    return a && items.includes(a) ? a : null;
  }

  _focus(el) {
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  _move(dir, root) {
    if (!root) return;
    const items = this._items(root);
    if (!items.length) return;
    const cur = this._current(items);
    if (!cur) {
      this._focus(root.querySelector('[data-pad-default]') && items.includes(root.querySelector('[data-pad-default]')) ? root.querySelector('[data-pad-default]') : items[0]);
      return;
    }
    // The name-entry letter wheel takes all four directions itself.
    if (cur.matches('[data-wheel]')) {
      cur.dispatchEvent(new CustomEvent('gb:wheel', { detail: { dir }, bubbles: true }));
      return;
    }
    // Sliders and pickers take left/right themselves.
    if ((dir === 'left' || dir === 'right') && cur.tagName === 'INPUT' && cur.type === 'range') {
      dir === 'right' ? cur.stepUp() : cur.stepDown();
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      cur.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if ((dir === 'left' || dir === 'right') && cur.tagName === 'SELECT') {
      const n = cur.options.length;
      cur.selectedIndex = Math.max(0, Math.min(n - 1, cur.selectedIndex + (dir === 'right' ? 1 : -1)));
      cur.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    // Long lists (Controls, standings, name entry): up / down walk the items
    // in reading order; a row of segmented buttons counts as one stop.
    if ((dir === 'up' || dir === 'down') && root.matches('[data-pad-linear]')) {
      const group = (el) => el.closest('.gz-seg') || el;
      const mine = group(cur);
      const step = dir === 'down' ? 1 : -1;
      for (let i = items.indexOf(cur) + step; i >= 0 && i < items.length; i += step) {
        const g = group(items[i]);
        if (g === mine) continue;
        const pick = g === items[i] ? items[i] : g.querySelector('[aria-pressed="true"]') || items[i];
        this._focus(items.includes(pick) ? pick : items[i]);
        return;
      }
      return;
    }
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    let best = null;
    let bestScore = Infinity;
    for (const el of items) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const dx = b.left + b.width / 2 - ax;
      const dy = b.top + b.height / 2 - ay;
      let main;
      let cross;
      if (dir === 'up') (main = -dy), (cross = Math.abs(dx));
      else if (dir === 'down') (main = dy), (cross = Math.abs(dx));
      else if (dir === 'left') (main = -dx), (cross = Math.abs(dy));
      else (main = dx), (cross = Math.abs(dy));
      if (main < 6) continue;
      // Overlap along the cross axis counts as "straight ahead".
      const overlap = dir === 'up' || dir === 'down' ? Math.min(a.right, b.right) - Math.max(a.left, b.left) : Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      const score = main + (overlap > 0 ? 0 : cross * 2.5);
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (best) this._focus(best);
  }

  _choose(root) {
    if (!root) return;
    const items = this._items(root);
    const cur = this._current(items);
    if (!cur) return this._focus(items[0]);
    if (cur.matches('[data-wheel]')) {
      cur.dispatchEvent(new CustomEvent('gb:wheel', { detail: { dir: 'ok' }, bubbles: true }));
      return;
    }
    if (cur.tagName === 'INPUT' && (cur.type === 'checkbox' || cur.type === 'radio')) cur.click();
    else if (cur.tagName === 'INPUT' || cur.tagName === 'TEXTAREA' || cur.tagName === 'SELECT') return;
    else cur.click();
    // The screen usually changes: put the highlight on the new one next frame.
    requestAnimationFrame(() => {
      const next = this._menuRoot();
      if (!next) return;
      const list = this._items(next);
      if (!this._current(list)) this._focus(next.querySelector('[data-pad-default]') || list[0]);
    });
  }

  _back(root) {
    if (!root) return;
    const items = this._items(root);
    const el = root.querySelector('[data-pad-back]') || items.find((b) => b.tagName === 'BUTTON' && BACK_TEXT.test(b.textContent || ''));
    if (el && !el.disabled) {
      el.click();
      requestAnimationFrame(() => {
        const next = this._menuRoot();
        if (!next) return;
        const list = this._items(next);
        // the screen put the highlight somewhere (e.g. back on the item you came from): keep it
        if (!this._current(list)) this._focus(next.querySelector('[data-pad-default]') || list[0]);
      });
    }
  }

  _setUsed(on) {
    if (this.used === on) return;
    this.used = on;
    document.documentElement.classList.toggle('pad-nav', on);
    window.dispatchEvent(new CustomEvent('gb:device', { detail: { used: on, kind: this.kind } }));
    if (on) {
      const root = this._menuRoot();
      if (root && !this._current(this._items(root))) this._focus(root.querySelector('[data-pad-default]') || this._items(root)[0]);
    }
  }

  // The game's hotkeys (pause, camera, music, mute) are keyboard handlers;
  // drive them the same way the touch buttons do.
  _key(key, mods = {}) {
    const code = key.length === 1 ? `Key${key.toUpperCase()}` : key;
    window.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, ...mods }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key, code, bubbles: true, ...mods }));
  }

  // --- rumble -----------------------------------------------------------------

  rumble(strong = 0.5, weak = 0.5, ms = 120) {
    if (!this.rumbleOn || !this.connected || !this.used) return;
    const gp = navigator.getGamepads?.()[this._index];
    try {
      const act = gp?.vibrationActuator;
      if (act?.playEffect) act.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak });
      else if (act?.pulse) act.pulse(Math.max(strong, weak), ms);
      else gp?.hapticActuators?.[0]?.pulse?.(Math.max(strong, weak), ms);
    } catch {
      /* unsupported: stay silent */
    }
  }

  /** Subscribe the rumble to game events. */
  bind(bus) {
    if (!bus?.on) return;
    // Remind the player of the layout as each shift starts.
    // (the HUD's intro card shows the pad layout at shift start)
    bus.on('hazard:hit', (e) => {
      if (e?.outcome === 'bump' || e?.kind === 'bump') this.rumble(0.25, 0.5, 90);
      else if (e?.kind === 'train' || e?.outcome === 'fatal') this.rumble(1, 1, 600);
      else this.rumble(0.8, 0.6, 260);
    });
    bus.on('rider:knockdown', () => this.rumble(1, 0.8, 420));
    bus.on('hazard:nearMiss', () => this.rumble(0, 0.35, 70));
    bus.on('break', () => this.rumble(0.3, 0.7, 140));
    bus.on('delivery', (e) => {
      if (e?.result === 'window') this.rumble(0.4, 0.8, 160);
      else if (e?.result === 'bonus' || e?.quality >= 0.85) this.rumble(0, 0.45, 60);
      else this.rumble(0, 0.25, 40);
    });
    bus.on('order:missed', () => this.rumble(0.2, 0, 80));
  }

  // --- connect / disconnect notice (a Gazette paper tag; styles in hud.css) -------

  _layoutLine() {
    const g = (a) => this.glyph(a);
    return `<span>${stickGlyph()} steer</span><span>${g('throw')} throw</span><span>${g('boost')} boost</span><span>${g('brake')} brake</span><span>${g('camera')} camera</span><span>${g('pause')} pause</span>`;
  }

  _notice(title, subHtml) {
    if (typeof document === 'undefined') return;
    let el = document.querySelector('.pad-notice');
    if (!el) {
      el = document.createElement('div');
      el.className = 'pad-notice';
      el.setAttribute('role', 'status');
      (document.getElementById('app') || document.body).appendChild(el);
    }
    el.innerHTML = `<strong></strong><span class="pn-keys">${subHtml.startsWith('<') ? subHtml : ''}</span>`;
    el.querySelector('strong').textContent = title;
    if (!subHtml.startsWith('<')) el.querySelector('.pn-keys').textContent = subHtml;
    el.classList.add('show');
    clearTimeout(this._noticeTimer);
    this._noticeTimer = setTimeout(() => el.classList.remove('show'), 5200);
  }
}

function isText(el) {
  if (!el) return false;
  const t = el.tagName;
  if (t === 'TEXTAREA' || el.isContentEditable) return true;
  return t === 'INPUT' && !/^(button|checkbox|radio|range|submit|reset)$/i.test(el.type || '');
}
