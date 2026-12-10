// Which device the player last used: 'gamepad' | 'touch' | 'keyboard'.
// Every hint on screen (HUD intro, throw-side chip, pause card, toasts, menu
// footers) asks this module, so a pad player never reads "press C" and a phone
// never shows a key name. It also keeps classes on <html> for CSS:
//   dev-pad / dev-touch / dev-kbd       the device in hand
//   pad-ps / pad-xbox / pad-generic     the kind of pad connected (if any)
//
//   device.attach(input)      Input (game/Input.js) — reads input.pad
//   device.scheme             current device
//   device.kind               pad kind
//   device.onChange(fn) -> off
// The gamepad layer dispatches `gb:device` (pad picked up / put down) and
// `gb:pad` (connected / disconnected) on window.
const listeners = new Set();
let input = null;
let scheme = 'keyboard';
let kind = 'generic';
let started = false;

const coarse = () => {
  try {
    return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
};

function set(next, nextKind = kind) {
  if (next === scheme && nextKind === kind) return;
  scheme = next;
  kind = nextKind;
  const cl = document.documentElement.classList;
  cl.toggle('dev-pad', scheme === 'gamepad');
  cl.toggle('dev-touch', scheme === 'touch');
  cl.toggle('dev-kbd', scheme === 'keyboard');
  for (const k of ['ps', 'xbox', 'generic']) cl.toggle(`pad-${k}`, !!input?.pad?.connected && kind === k);
  for (const fn of [...listeners]) {
    try {
      fn(scheme, kind);
    } catch (e) {
      console.warn?.('[gigaboy] device listener', e?.message || e);
    }
  }
}

function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  scheme = coarse() ? 'touch' : 'keyboard';
  const cl = document.documentElement.classList;
  cl.add(scheme === 'touch' ? 'dev-touch' : 'dev-kbd');
  window.addEventListener('keydown', (e) => {
    if (e.isTrusted) set('keyboard');
  });
  window.addEventListener('pointerdown', (e) => {
    if (!e.isTrusted) return;
    set(e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : coarse() && e.pointerType !== 'mouse' ? 'touch' : 'keyboard');
  });
  window.addEventListener('gb:device', (e) => {
    const d = e.detail || {};
    if (d.used) set('gamepad', d.kind || kind);
  });
  window.addEventListener('gb:pad', (e) => {
    const d = e.detail || {};
    if (d.connected) set(scheme, d.kind || kind);
    else if (scheme === 'gamepad') set(coarse() ? 'touch' : 'keyboard');
    else set(scheme, kind);
  });
}

export const device = {
  attach(inp) {
    input = inp;
    start();
    if (inp?.pad?.used) set('gamepad', inp.pad.kind);
    else if (inp?.pad?.connected) set(scheme, inp.pad.kind);
  },
  get scheme() {
    return scheme;
  },
  get kind() {
    return input?.pad?.kind || kind;
  },
  get pad() {
    return input?.pad || null;
  },
  /** True when hints should show pad buttons. */
  get isPad() {
    return scheme === 'gamepad';
  },
  get isTouch() {
    return scheme === 'touch';
  },
  onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  /** Force a scheme (harness / tests). */
  _set: set,
};
