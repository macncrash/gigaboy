// In-game HUD for a chase-camera game. Pure DOM over the canvas:
//   top bar      orders done / target, ammo (with the empty / reload state),
//                boost meter · time · cash, rating stars, combo counter
//   power-ups    chips with a ring timer
//   next house   an edge arrow toward the next order while its porch is
//                OFF screen (on screen, the 3D pin over the porch is the
//                marker — one marker, not two) + a "throw side" chip on
//                two-sided levels, driven by throws.aimSide (event throw:aim)
//                so it always names the side the arc is showing
//   toasts       at most two, compact, in the left column (never over the
//                road, the vanishing point or the pause / CAM buttons)
//   pops         one cash pop per delivery at the porch; pops that would
//                overlap are stacked, at most three at a time
//   intro        the controls, once per shift, for the device in hand
//                (keyboard keys, the pad's own buttons, or the touch buttons;
//                input/device.js) — docked bottom-left on wide screens so the
//                rider, the arc and the first porch stay in view
// `update(state)` takes Session.hudState(); ui/bindings feeds the events.
import * as THREE from 'three';
import { icon } from './gazette/icons.js';
import { device } from '../input/device.js';
import { hint } from '../input/hints.js';

const TOAST_MAX = 2;
const POP_MAX = 3;
const POP_LIFE = 1100; // ms
const TOAST_LIFE = 1700; // ms
const INTRO_LIFE = 9000; // ms, wall-clock fallback
const INTRO_RIDE = 6; // s of riding
const EDGE = 34; // px margin for the edge indicator
const PU_ICON = { energy: 'can', star: 'star', cash: 'cash', shield: 'shield', magnet: 'magnet' };

export class Hud {
  constructor(root) {
    this.root = root;
    this.project = null; // (Vector3) -> {x, y} | null — set by ui/bindings
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="hud-bar">
        <div class="hb-left">
          <div class="hb-pill hb-orders"><span class="hb-ico">${icon('box')}</span><b data-del>0</b><small>/ <span data-tgt>0</span></small>
            <i class="hb-prog"><i data-prog></i></i></div>
          <div class="hb-pill hb-ammo" data-ammo-wrap><span class="hb-ico">${icon('bag')}</span><span class="hb-pips" data-ammo></span><em data-ammo-note></em></div>
          <div class="hb-boost" data-boost><span>${icon('bolt')}</span><i><i data-boost-fill></i></i></div>
          <div class="hud-pu" data-pu></div>
          <div class="hud-toasts" data-toasts></div>
        </div>
        <div class="hb-mid"><div class="hb-time" data-time></div></div>
        <div class="hb-right">
          <div class="hb-cash" data-cash>$0.00</div>
          <div class="hb-pen" data-pen></div>
          <div class="hb-stars" data-stars></div>
          <div class="hud-combo" data-combo><b data-combo-n></b><span>COMBO</span><small data-combo-m></small></div>
        </div>
      </div>
      <div class="hud-pops" data-pops></div>
      <div class="hud-next" data-next><i class="hn-arrow"></i><span data-next-d></span></div>
      <div class="hud-side" data-side></div>
      <div class="hud-down" data-down><b>WIPED OUT!</b><span>getting back on…</span></div>
      <div class="hud-intro" data-intro></div>
    `;
    const q = (k) => this.el.querySelector(`[data-${k}]`);
    this.$ = {
      del: q('del'),
      tgt: q('tgt'),
      prog: q('prog'),
      ammoWrap: q('ammo-wrap'),
      ammo: q('ammo'),
      ammoNote: q('ammo-note'),
      boost: q('boost'),
      boostFill: q('boost-fill'),
      pu: q('pu'),
      time: q('time'),
      cash: q('cash'),
      pen: q('pen'),
      stars: q('stars'),
      combo: q('combo'),
      comboN: q('combo-n'),
      comboM: q('combo-m'),
      toasts: q('toasts'),
      pops: q('pops'),
      next: q('next'),
      nextD: q('next-d'),
      side: q('side'),
      down: q('down'),
      intro: q('intro'),
    };
    this._leftEl = this.el.querySelector('.hb-left');
    this._boostEl = this.el.querySelector('.hb-boost');
    this._rightEl = this.el.querySelector('.hb-right');
    this._last = {};
    this._toasts = [];
    this._pops = [];
    this._aim = null; // { side, nextSide, fixed, invert } from throw:aim
    this._next = null;
    this._nextPos = new THREE.Vector3();
    this._raf = 0;
    this._introTimer = 0;
    this._starsHtml = '';
    this._introLevel = null;
    // Hints follow the device in hand: redraw what shows buttons when it changes.
    this._offDevice = device.onChange(() => {
      this._last.sideKey = null;
      this._renderSide(this._aim);
      if (this._introLevel && this.$.intro.classList.contains('show') && !this.$.intro.classList.contains('out')) this._fillIntro(this._introLevel, false);
    });
  }

  mount() {
    this.root.appendChild(this.el);
    this._last = {};
    this._next = null;
    this.$.toasts.textContent = '';
    this.$.pops.textContent = '';
    this._toasts.length = 0;
    this._pops.length = 0;
    this._aim = null;
    this._renderSide(null);
    cancelAnimationFrame(this._raf);
    const loop = () => {
      this._raf = requestAnimationFrame(loop);
      this._placeNext();
    };
    loop();
  }

  unmount() {
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    clearTimeout(this._introTimer);
    this.el.remove();
  }

  // ---- state -> DOM (≈15 fps, plus immediately after any bus event) ------

  update(s) {
    const L = this._last;
    const $ = this.$;
    const set = (key, val, fn) => {
      if (L[key] !== val) {
        L[key] = val;
        fn(val);
      }
    };

    set('del', s.delivered, (v) => ($.del.textContent = v));
    set('tgt', s.target, (v) => ($.tgt.textContent = v));
    set('prog', Math.round((100 * s.delivered) / Math.max(1, s.target)), (v) => ($.prog.style.width = `${Math.min(100, v)}%`));

    // Ammo pips; an empty bag (or a reload, if one lands) gets its own state.
    const max = Math.max(s.maxAmmo ?? s.ammo, s.ammo);
    set('ammo', `${s.ammo}/${max}`, () => {
      const pips = max <= 12 ? max : 0;
      let html = '';
      for (let i = 0; i < pips; i++) html += `<i class="${i < s.ammo ? 'on' : ''}"></i>`;
      $.ammo.innerHTML = pips ? html : `<b>${s.ammo}</b>`;
      $.ammoWrap.classList.toggle('empty', s.ammo <= 0);
      $.ammoWrap.classList.toggle('low', s.ammo > 0 && s.ammo <= 1);
    });
    const reloading = s.reload != null && s.reload < 1;
    set('ammoNote', s.ammo <= 0 ? (reloading ? 'reloading' : 'empty') : reloading ? 'reloading' : '', (v) => {
      $.ammoNote.textContent = v === 'empty' ? 'GRAB A CRATE' : v === 'reloading' ? 'RELOADING' : '';
    });

    set('boost', Math.round(s.stamina * 100), (v) => $.boostFill.style.setProperty('--pct', `${v}%`));
    const energy = (s.powerups || []).some((p) => p.id === 'energy');
    set('boosting', `${!!s.boosting}|${energy}|${s.stamina < 0.15}`, () => {
      $.boost.classList.toggle('on', !!s.boosting);
      $.boost.classList.toggle('free', energy);
      $.boost.classList.toggle('low', s.stamina < 0.15 && !energy);
    });

    set('cash', s.score.toFixed(2), (v) => ($.cash.textContent = `$${v}`));
    set('pen', s.penalties, (v) => ($.pen.textContent = v > 0 ? `−$${Math.round(v)} penalties` : ''));
    set('stars', s.stars, (v) => ($.stars.innerHTML = renderStars(v)));

    // Combo: escalates in four tiers and bumps on every step.
    set('combo', s.combo, (v) => {
      const on = v >= 2;
      $.combo.classList.toggle('show', on);
      if (!on) return;
      $.comboN.textContent = `×${v}`;
      $.comboM.textContent = s.comboMult ? `tips ×${s.comboMult.toFixed(2).replace(/0$/, '')}` : '';
      $.combo.className = `hud-combo show t${v >= 10 ? 4 : v >= 6 ? 3 : v >= 4 ? 2 : 1}`;
      bump($.combo);
    });

    if (s.timeLeft != null) {
      const t = Math.ceil(s.timeLeft);
      set('time', t, () => {
        $.time.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
        $.time.classList.toggle('low', s.timeLeft <= 15);
        $.time.classList.toggle('crit', s.timeLeft <= 5);
        if (s.timeLeft <= 10) bump($.time);
      });
    } else set('time', null, () => ($.time.textContent = ''));

    set('down', !!s.knockedDown, (v) => $.down.classList.toggle('show', v));
    if (s.clock > INTRO_RIDE) this.hideIntro(); // also expires on ride time (pauses don't eat it)
    this._renderPowerups(s.powerups || []);

    // Layout probes for the indicator (cheap; ~15 Hz).
    this._top = this.$.time.getBoundingClientRect().bottom;
    // (the left column's toasts come and go: measure down to the power-ups)
    this._sideBottom = Math.max(this.$.pu.getBoundingClientRect().bottom, this._boostEl.getBoundingClientRect().bottom, this._rightEl.getBoundingClientRect().bottom);
    // ... and the left column with its toasts, for the edge arrow
    this._leftBottom = Math.max(this._leftEl.getBoundingClientRect().bottom, this.$.toasts.getBoundingClientRect().bottom);
    // Next deliverable house: remembered for the per-frame edge indicator.
    const n = s.next;
    if (n?.pos) {
      this._nextPos.set(n.pos.x, n.pos.y + 1.8, n.pos.z);
      this._next = { side: n.side, dist: n.dist };
    } else this._next = null;
    set('nextD', n ? Math.round(n.dist) : -1, (v) => ($.nextD.textContent = v >= 0 ? `${v} m` : ''));
    set('nextNear', n ? n.dist < 16 : false, (v) => $.next.classList.toggle('near', v));

    this._sideNear = s.deliverSide == null && n ? n.dist < 22 : false;
    set('sideNear', this._sideNear, (v) => $.side.classList.toggle('near', v));
  }

  /**
   * Throw-side chip (two-sided levels). Driven by the same value as the arc:
   * `side` is where a throw released now goes; `nextSide` the next open
   * order's side. Mirrored levels swap only which key to press.
   */
  aim(a) {
    this._aim = a && !a.fixed && a.side ? a : null;
    this._renderSide(this._aim);
  }

  _renderSide(a) {
    const el = this.$.side;
    const key = a ? `${a.side}|${a.nextSide}|${!!a.invert}` : '';
    if (key === this._last.sideKey) return;
    this._last.sideKey = key;
    if (!a) return el.classList.remove('show');
    const left = a.side < 0;
    const other = left ? 'right' : 'left';
    // The key that switches to the other side (mirrored levels flip it).
    const sw = left !== !!a.invert ? icon('right', 'hs-key') : icon('left', 'hs-key');
    const off = a.nextSide && a.nextSide !== a.side; // the next order is on the other side
    // The control that switches (mirrored levels flip it), as the device in hand shows it.
    const swDir = left !== !!a.invert ? 'right' : 'left';
    const verb = device.isPad ? 'stick' : 'hold';
    const sw2 = `${verb} ${hint('steer', swDir) || sw}`;
    const hint2 = off ? `order is ${other} · ${sw2}` : `${sw2} for ${other}`;
    el.innerHTML = left ? `<b>${icon('left')}LEFT</b><small>${hint2}</small>` : `<small>${hint2}</small><b>RIGHT${icon('right')}</b>`;
    el.className = `hud-side show ${left ? 'l' : 'r'}${off ? ' off' : ''}${this._sideNear ? ' near' : ''}`;
  }

  _renderPowerups(list) {
    const key = list.map((p) => p.id).join(',');
    if (key !== this._last.puKey) {
      this._last.puKey = key;
      this.$.pu.innerHTML = list
        .map((p) => `<div class="pu-chip pu-${p.id}" data-id="${p.id}"><span class="pu-ring"><b>${icon(PU_ICON[p.id] || 'bolt')}</b></span><em>${p.name}</em></div>`)
        .join('');
      this._puEls = [...this.$.pu.children];
    }
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const el = this._puEls?.[i];
      if (!el) continue;
      const frac = Math.max(0, Math.min(1, p.remaining / p.duration));
      el.style.setProperty('--pu', `${Math.round(frac * 360)}deg`);
      el.classList.toggle('ending', p.remaining < 2);
    }
  }

  // Edge indicator: over the porch when it is on screen, pinned to the
  // nearest edge (arrow pointing out) when it is not.
  _placeNext() {
    const el = this.$.next;
    // (a porch level with the rider is being passed, not a place to go)
    if (!this._next || !this.project || this._next.dist < 3) {
      if (this._last.nextShow !== false) {
        this._last.nextShow = false;
        el.classList.remove('show');
      }
      return;
    }
    const W = window.innerWidth;
    const H = window.innerHeight;
    const p = this.project(this._nextPos);
    const top = this._top || 60;
    let x;
    let y;
    let ang = 90; // arrow: degrees, 90 = pointing down at the porch
    let off = false;
    if (!p) {
      // Behind the camera: stick to the side of the house.
      off = true;
      x = this._next.side < 0 ? EDGE : W - EDGE;
      y = H * 0.5;
      ang = this._next.side < 0 ? 180 : 0;
    } else {
      x = p.x;
      y = p.y;
      // Keep clear of the bar's side clusters near the corners.
      const minY = (x < 360 ? Math.max(this._leftBottom || 0, this._sideBottom || top) : x > W - 230 ? this._sideBottom || top : top) + EDGE;
      const maxY = H * 0.78;
      if (x < EDGE || x > W - EDGE || y < minY || y > maxY) {
        off = true;
        const cx = W / 2;
        const cy = H / 2;
        ang = (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
        x = Math.min(W - EDGE, Math.max(EDGE, x));
        y = Math.min(maxY, Math.max(minY, y));
      }
    }
    // On screen the 3D pin is the marker: the HUD only points off-screen.
    if (!off) {
      if (this._last.nextShow !== false) {
        this._last.nextShow = false;
        el.classList.remove('show');
      }
      return;
    }
    if (this._last.nextShow !== true) {
      this._last.nextShow = true;
      el.classList.add('show');
    }
    el.classList.add('off');
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    el.style.setProperty('--ang', `${ang.toFixed(0)}deg`);
  }

  // ---- transient messages ------------------------------------------------

  /**
   * Compact toast in the left column. kind: 'good' | 'bad' | 'info' | 'power' | 'warn'.
   * The same `key` again while it is up refreshes it in place (no "×4"
   * counters that read as four hazards); `text` may be a function of how many
   * times it fired (n), e.g. (n) => `${n} MISSED ORDERS`.
   */
  toast(text, kind = 'info', { icon = '', life = TOAST_LIFE, key = typeof text === 'string' ? text : kind } = {}) {
    const box = this.$.toasts;
    const now = performance.now();
    const dup = this._toasts.find((t) => t.key === key && t.until > now);
    if (dup) {
      dup.n++;
      dup.until = now + life;
      dup.el.innerHTML = `${icon ? `<i>${icon}</i>` : ''}<span></span>`;
      dup.el.querySelector('span').textContent = typeof text === 'function' ? text(dup.n) : text;
      dup.el.className = `toast-msg ${kind}`;
      bump(dup.el);
      clearTimeout(dup.timer);
      dup.timer = setTimeout(() => this._dropToast(dup), life);
      return;
    }
    const el = document.createElement('div');
    el.className = `toast-msg ${kind}`;
    el.innerHTML = `${icon ? `<i>${icon}</i>` : ''}<span></span>`;
    el.querySelector('span').textContent = typeof text === 'function' ? text(1) : text;
    box.prepend(el);
    const t = { el, key, n: 1, until: now + life };
    t.timer = setTimeout(() => this._dropToast(t), life);
    this._toasts.unshift(t);
    while (this._toasts.length > TOAST_MAX) this._dropToast(this._toasts[this._toasts.length - 1], true);
  }

  _dropToast(t, now = false) {
    const i = this._toasts.indexOf(t);
    if (i >= 0) this._toasts.splice(i, 1);
    clearTimeout(t.timer);
    if (now) return t.el.remove();
    t.el.classList.add('out');
    setTimeout(() => t.el.remove(), 220);
  }

  /**
   * Small pop at a screen position (px): cash at the porch, a short word at
   * the rider. A pop that would land on a live one stacks above it; at most
   * POP_MAX are up at once (the oldest goes).
   */
  pop(text, kind, x, y, big = false, glyph = '') {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const phone = Math.min(W, H) < 500;
    const now = performance.now();
    for (let i = this._pops.length - 1; i >= 0; i--) if (this._pops[i].until <= now) this._pops.splice(i, 1);
    const px = Math.min(W - (phone ? 48 : 70), Math.max(phone ? 48 : 70, x));
    const corner = px < 260 || px > W - 260;
    const top = (corner ? this._sideBottom || 100 : this._top || 60) + 18;
    let py = Math.min(H * 0.8, Math.max(top, y));
    const step = phone ? 24 : 30;
    for (let k = 0; k < POP_MAX; k++) {
      const hit = this._pops.find((p) => Math.abs(p.x - px) < (phone ? 80 : 110) && Math.abs(p.y - py) < step);
      if (!hit) break;
      // stack downward: above the porch is its pin (the check rising away)
      py = Math.min(H * 0.8, hit.y + step);
    }
    while (this._pops.length >= POP_MAX) this._pops.shift().el.remove();
    const f = document.createElement('div');
    f.className = `hud-pop ${kind}${big ? ' big' : ''}`;
    f.textContent = text;
    if (glyph) f.insertAdjacentHTML('afterbegin', glyph);
    f.style.left = `${px}px`;
    f.style.top = `${py}px`;
    this.$.pops.appendChild(f);
    const rec = { el: f, x: px, y: py, until: now + POP_LIFE };
    this._pops.push(rec);
    setTimeout(() => f.remove(), POP_LIFE);
  }

  /** Legacy floating text (kept for callers outside ui/bindings). */
  float(text, kind, x, y) {
    if (kind === 'penalty') this.toast(text, 'bad');
    else this.pop(text, 'good', x, y);
  }

  /** The controls, once per shift, for the device in hand. */
  intro(level) {
    if (!level) return;
    this._introLevel = level;
    this._fillIntro(level, true);
    clearTimeout(this._introTimer);
    this._introTimer = setTimeout(() => this.hideIntro(), INTRO_LIFE);
  }

  _fillIntro(level, animate) {
    const el = this.$.intro;
    const t = level.timeLimit;
    const time = t ? ` in ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : '';
    const two = level.deliverSide == null;
    const goal = `Deliver <b>${level.target} ${esc(level.item || 'orders')}</b>${time}`;
    const arc = 'The <b>dotted arc</b> shows where it lands — <b class="hi-on">green</b> = on the porch.';
    const sideTip = two
      ? 'Orders on <b>both sides</b>: steer to pick a side; riding straight throws toward the next order.'
      : 'Ride to the <b class="hi-ring">orange ring</b> and throw — mailbox = bonus.';
    const s = device.scheme;
    const keys =
      s === 'touch'
        ? `<span>${hint('steer', 'left')}${hint('steer', 'right')} steer</span><span>${hint('boost')}${hint('brake')} hold</span><span>${hint('throw')} toss</span>`
        : `<span>${hint('steer')} steer</span><span>${hint('boost')} boost</span><span>${hint('brake')} brake</span><span>${hint('throw')} throw</span>`;
    const more = s === 'touch' ? '' : `<p class="hi-more"><span>${hint('camera')} camera</span><span>${hint('music')} music</span><span>${hint('pause')} pause</span></p>`;
    el.innerHTML = `
      <p class="hi-kicker">Today's route</p>
      <h3>${esc(shortName(level.name))}</h3>
      <p class="hi-goal">${goal}</p>
      <div class="hi-keys hi-${s}">${keys}</div>
      <p class="hi-tip">${arc}<br>${sideTip}${level.invertSteer ? `<br><b class="hi-warn">${icon('mirror')} Controls are MIRRORED</b>` : ''}</p>
      ${more}`;
    if (animate) el.classList.remove('out');
    el.classList.add('show');
    el.classList.toggle('two', two); // two-sided: sit above the throw-side chip on touch
  }

  hideIntro(immediate = false) {
    const el = this.$.intro;
    if (!el.classList.contains('show')) return;
    if (immediate) {
      clearTimeout(this._introTimer);
      return el.classList.remove('show', 'out');
    }
    el.classList.add('out');
    clearTimeout(this._introTimer);
    this._introTimer = setTimeout(() => el.classList.remove('show', 'out'), 400);
  }
}

// Restart a short CSS "bump" animation on an element.
function bump(el) {
  el.classList.remove('bump');
  void el.offsetWidth; // reflow so the animation restarts
  el.classList.add('bump');
}

function renderStars(n) {
  let html = '';
  for (let i = 0; i < 5; i++) {
    const f = Math.max(0, Math.min(1, n - i));
    html += `<i style="--f:${Math.round(f * 100)}%"></i>`;
  }
  return html;
}

function shortName(name = '') {
  return String(name).replace(/^Level\s*\d+\s*[—-]\s*/, '');
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
