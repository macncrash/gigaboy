// Notices, D5: the controls. Opens from the front page and from the pause card.
//
//   Controller  every in-shift action with the connected pad's own button
//               (✕ ○ □ △ on PlayStation, A B X Y on Xbox), Change = press-to-bind
//               (a button another action had is swapped over), rumble on/off,
//               stick deadzone, reset to default. Menus always use the
//               choose / back buttons; steering is the stick or the D-pad.
//   Keyboard    the keys (fixed), listed.
//   Touch       the on-screen buttons, listed.
// Saved in the profile (profile.controls) through onChange(controls).
// Every control is a button, so it works with a pad, a keyboard or a finger.
//
//   Controls({ pad, controls, scheme, onChange, onBack }) -> element
//     el.cancel()   stop listening for a button (returns true if it was)
//     el.unmount()  drop window listeners (flow calls it when the page goes)
import { chip, esc, page, sectionHead, wire } from '../gazette/paper.js';
import { icon } from '../gazette/icons.js';
import { DEADZONE } from '../../data/profile.js';
import { ACTIONS, B, DEFAULT_PAD, KEYBOARD, PAD_NAME, TOUCH, buttonName, glyph, keyGlyph, liveExtras, rebind, stickGlyph } from '../../input/buttons.js';

const LISTEN_MS = 5000;

const seg = (act, value, options, key = '') =>
  `<div class="gz-seg" role="group">${options
    .map(([v, label]) => `<button type="button" class="gz-seg-btn" data-act="${act}"${key ? ` data-key="${key}"` : ''} data-value="${v}" aria-pressed="${String(v) === String(value)}">${esc(label)}</button>`)
    .join('')}</div>`;

export function Controls({ pad, controls, scheme = 'keyboard', onChange, onBack }) {
  let c = { pad: { ...DEFAULT_PAD, ...(controls?.pad || {}) }, rumble: controls?.rumble !== false, deadzone: controls?.deadzone ?? DEADZONE };
  let tab = scheme === 'gamepad' ? 'pad' : scheme === 'touch' ? 'touch' : pad?.connected ? 'pad' : 'keys';
  let listening = null; // action id while waiting for a button
  let listenTimer = 0;
  let flash = null; // { action, text } after a bind

  const head = sectionHead({
    section: 'Section D5 · Notices',
    title: 'Controls',
    glyph: 'pad',
    deck: 'Ride with a controller, the keyboard or the touch buttons. Controller buttons can be changed; your layout is saved on this device.',
  });
  const body = `
    <div class="gz-ctl-tabs" data-tabs></div>
    <div class="gz-ctl" data-panel></div>
    <div class="gz-actions">${chip({ act: 'back', label: 'Back', glyph: 'back', attrs: 'data-pad-back' })}</div>`;
  const el = page({ id: 'controls', head, body, wide: true });
  el.dataset.padLinear = '';
  const kind = () => pad?.kind || 'generic';

  function deviceLine() {
    if (pad?.connected) return `<p class="gz-ctl-device on">${icon('pad')}<span><b>${esc(PAD_NAME[kind()])}</b> connected</span></p>`;
    return `<p class="gz-ctl-device">${icon('pad')}<span>No controller yet. Plug one in (or pair it) and press any button.</span></p>`;
  }

  function padPanel() {
    const k = kind();
    const can = !!pad?.connected;
    const rows = ACTIONS.map((a) => {
      const b = c.pad[a.id];
      const extras = liveExtras(c.pad, a.id);
      const isListening = listening === a.id;
      const done = flash?.action === a.id ? `<em class="gz-ctl-flash">${esc(flash.text)}</em>` : '';
      return `<div class="gz-ctl-row${isListening ? ' listening' : ''}" data-row="${a.id}">
          <div class="gz-ctl-what"><b>${esc(a.label)}</b><small>${esc(a.note)}</small></div>
          <div class="gz-ctl-btns">${
            isListening
              ? `<span class="gz-ctl-wait">${icon('clock')}Press a button…</span>`
              : `${glyph(k, b, 'big')}${extras.length ? `<small class="gz-ctl-also">also ${extras.map((e) => glyph(k, e)).join('')}</small>` : ''}${done}`
          }</div>
          <button type="button" class="gz-chip gz-ctl-change" data-act="bind" data-id="${a.id}"${can ? '' : ' disabled'} aria-label="Change the ${esc(a.label)} button">${isListening ? `${icon('x')}<span>Cancel</span>` : `${icon('wrench')}<span>Change</span>`}</button>
        </div>`;
    }).join('');
    const dz = Math.round(c.deadzone * 100);
    return `${deviceLine()}
      <div class="gz-ctl-list">
        <div class="gz-ctl-row fixed">
          <div class="gz-ctl-what"><b>Steer</b><small>Left stick or D-pad</small></div>
          <div class="gz-ctl-btns">${stickGlyph('', 'big')}${glyph(k, B.left)}${glyph(k, B.right)}</div>
          <span class="gz-ctl-fixed">fixed</span>
        </div>
        ${rows}
        <div class="gz-ctl-row fixed">
          <div class="gz-ctl-what"><b>Menus</b><small>Choose · back</small></div>
          <div class="gz-ctl-btns">${glyph(k, B.cross, 'big')}${glyph(k, B.circle, 'big')}</div>
          <span class="gz-ctl-fixed">fixed</span>
        </div>
      </div>
      ${can ? '' : `<p class="gz-ctl-note">${icon('warn')}<span>Connect a controller to change its buttons.</span></p>`}
      <div class="gz-setlist gz-ctl-opts">
        <div class="gz-set">
          <div class="gz-set-label">${icon('burst')}<span><b>Rumble</b><small>Bumps, crashes and deliveries</small></span></div>
          ${seg('rumble', c.rumble, [[true, 'On'], [false, 'Off']])}
        </div>
        <div class="gz-set">
          <div class="gz-set-label">${icon('target')}<span><b>Stick deadzone</b><small>How far the stick moves before you steer</small></span></div>
          <div class="gz-seg"><button type="button" class="gz-seg-btn" data-act="dz" data-value="-1" aria-label="Smaller deadzone">−</button><span class="gz-seg-val">${dz}%</span><button type="button" class="gz-seg-btn" data-act="dz" data-value="1" aria-label="Larger deadzone">+</button></div>
        </div>
        <div class="gz-set">
          <div class="gz-set-label">${icon('back')}<span><b>Default layout</b><small>Nothing is inverted by default</small></span></div>
          <div class="gz-seg"><button type="button" class="gz-seg-btn" data-act="reset">Reset</button></div>
        </div>
      </div>`;
  }

  const keyCaps = (keys) => keys.map((group) => `<span class="gz-ctl-keys">${group.map((k) => keyGlyph(k === 'Click' ? 'Click' : k)).join('')}</span>`).join('<i class="gz-or">or</i>');

  function keysPanel() {
    return `<p class="gz-ctl-device on">${icon('keyboard')}<span><b>Keyboard</b> and mouse (click throws)</span></p>
      <div class="gz-ctl-list">${KEYBOARD.map((r) => `<div class="gz-ctl-row fixed"><div class="gz-ctl-what"><b>${esc(r.label)}</b></div><div class="gz-ctl-btns">${keyCaps(r.keys)}</div></div>`).join('')}</div>
      <p class="gz-ctl-note">${icon('warn')}<span>Keys are fixed. In menus: arrows move, Enter chooses, Esc goes back.</span></p>`;
  }

  function touchPanel() {
    const cap = (k) => (k.startsWith(':') ? `<kbd class="kb tc">${icon(k.slice(1))}</kbd>` : `<kbd class="kb tc wide"><b>${esc(k)}</b></kbd>`);
    return `<p class="gz-ctl-device on">${icon('hand')}<span><b>Touch</b>: the buttons along the bottom of the screen</span></p>
      <div class="gz-ctl-list">${TOUCH.map((r) => `<div class="gz-ctl-row fixed"><div class="gz-ctl-what"><b>${esc(r.label)}</b></div><div class="gz-ctl-btns">${r.keys.map(cap).join('')}</div></div>`).join('')}</div>`;
  }

  function render() {
    const a = document.activeElement;
    const keep = a && el.contains(a) ? `[data-act="${a.dataset.act}"]${a.dataset.id ? `[data-id="${a.dataset.id}"]` : ''}${a.dataset.value ? `[data-value="${a.dataset.value}"]` : ''}` : null;
    el.querySelector('[data-tabs]').innerHTML = seg('tab', tab, [['pad', 'Controller'], ['keys', 'Keyboard'], ['touch', 'Touch']]);
    el.querySelector('[data-panel]').innerHTML = tab === 'pad' ? padPanel() : tab === 'touch' ? touchPanel() : keysPanel();
    el.dataset.tab = tab;
    wire(el.querySelector('[data-tabs]'), { tab: (e, b) => ((tab = b.dataset.value), cancel(), render()) });
    wire(el.querySelector('[data-panel]'), {
      bind: (e, b) => (listening === b.dataset.id ? (cancel(), render()) : listen(b.dataset.id)),
      rumble: (e, b) => save({ ...c, rumble: b.dataset.value === 'true' }),
      dz: (e, b) => save({ ...c, deadzone: Math.round(Math.max(0.06, Math.min(0.42, c.deadzone + 0.04 * +b.dataset.value)) * 100) / 100 }),
      reset: () => {
        flash = null;
        save({ pad: { ...DEFAULT_PAD }, rumble: true, deadzone: DEADZONE });
      },
    });
    if (keep) (el.querySelector(keep) || el.querySelector('[data-act="tab"][aria-pressed="true"]'))?.focus({ preventScroll: true });
  }

  function save(next) {
    c = next;
    onChange?.(structuredClone(c));
    render();
  }

  function listen(action) {
    if (!pad?.connected) return;
    cancel();
    listening = action;
    flash = null;
    render();
    pad.capture((i) => {
      clearTimeout(listenTimer);
      listening = null;
      const before = c.pad;
      const after = rebind(before, action, i);
      const swapped = ACTIONS.find((a) => a.id !== action && before[a.id] === i);
      flash = { action, text: swapped ? `swapped with ${swapped.label}` : 'saved' };
      save({ ...c, pad: after });
      el.querySelector(`[data-act="bind"][data-id="${action}"]`)?.focus({ preventScroll: true });
    });
    listenTimer = setTimeout(() => {
      cancel();
      render();
    }, LISTEN_MS);
  }

  function cancel() {
    clearTimeout(listenTimer);
    const was = !!listening;
    listening = null;
    pad?.cancelCapture?.();
    return was;
  }

  const onPad = () => {
    if (!el.isConnected) return;
    if (pad?.connected && tab !== 'pad' && !listening) tab = 'pad';
    render();
  };
  window.addEventListener('gb:pad', onPad);

  el.cancel = () => {
    const was = cancel();
    if (was) render();
    return was;
  };
  el.unmount = () => {
    cancel();
    window.removeEventListener('gb:pad', onPad);
  };
  wire(el.querySelector('.gz-actions'), {
    back: () => {
      if (el.cancel()) return;
      onBack();
    },
  });
  render();
  el.buttonName = (i) => buttonName(kind(), i);
  return el;
}
