// Controller buttons: the standard-mapping indices, how each kind of pad
// labels them, the remappable game actions with their default buttons, and
// small inline-SVG glyphs for the HUD and menus (no emoji, no image files).
//
//   kind     'ps' | 'xbox' | 'generic'   (input/Gamepad.js padKind(id))
//   glyph(kind, index)   -> HTML for one button   (<span class="pb ...">)
//   keyGlyph('Space')    -> HTML for one keyboard key (<kbd class="kb">)

// Standard-mapping button indices.
export const B = { cross: 0, circle: 1, square: 2, triangle: 3, l1: 4, r1: 5, l2: 6, r2: 7, share: 8, options: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15, home: 16, pad: 17 };

/** Buttons a player may bind an action to (not the D-pad: it steers and moves menus). */
export const BINDABLE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 17];

/**
 * Remappable in-shift actions, in the order the Controls page lists them.
 *   hold     read every frame (analog triggers count past a threshold)
 *   extras   also act on these buttons while no action has them as its own
 *            (the old layout: R1 / Square throw, Circle brakes)
 */
export const ACTIONS = [
  { id: 'throw', label: 'Throw', note: 'Toss the order', extras: [B.r1, B.square] },
  { id: 'boost', label: 'Boost', note: 'Hold; stick up works too', hold: true },
  { id: 'brake', label: 'Brake', note: 'Hold; stick down works too', hold: true, extras: [B.circle] },
  { id: 'camera', label: 'Camera', note: 'Chase or isometric' },
  { id: 'pause', label: 'Pause', note: 'Also resumes' },
  { id: 'music', label: 'Next track', note: 'Change the music' },
  { id: 'mute', label: 'Mute', note: 'Sound on / off' },
];

export const DEFAULT_PAD = { throw: B.cross, boost: B.r2, brake: B.l2, camera: B.triangle, pause: B.options, music: B.share, mute: B.l3 };

/** A clean action -> button map from anything stored (unknown / duplicate entries fall back to the defaults). */
export function cleanBindings(raw) {
  const out = { ...DEFAULT_PAD };
  if (!raw || typeof raw !== 'object') return out;
  const used = new Set();
  for (const a of ACTIONS) {
    const v = raw[a.id];
    if (Number.isInteger(v) && BINDABLE.includes(v) && !used.has(v)) out[a.id] = v;
    used.add(out[a.id]);
  }
  // A clash left by the fallback: give the later action a free default.
  const seen = new Map();
  for (const a of ACTIONS) {
    if (seen.has(out[a.id])) {
      const free = BINDABLE.find((b) => !Object.values(out).includes(b));
      out[a.id] = free ?? out[a.id];
    }
    seen.set(out[a.id], a.id);
  }
  return out;
}

/** Bind `action` to `button`; an action that already had that button takes over the old one (swap). */
export function rebind(bindings, action, button) {
  const out = { ...bindings };
  const prev = out[action];
  for (const a of ACTIONS) if (a.id !== action && out[a.id] === button) out[a.id] = prev;
  out[action] = button;
  return out;
}

/** button index -> action id (primaries, then extras on buttons nobody owns). Length 18. */
export function buttonMap(bindings) {
  const map = new Array(18).fill(null);
  for (const a of ACTIONS) map[bindings[a.id]] = a.id;
  for (const a of ACTIONS) for (const e of a.extras || []) if (map[e] == null) map[e] = a.id;
  return map;
}

/** Extra buttons that are live for `action` with these bindings. */
export function liveExtras(bindings, action) {
  const map = buttonMap(bindings);
  const a = ACTIONS.find((x) => x.id === action);
  return (a?.extras || []).filter((e) => map[e] === action);
}

// ---- names and glyphs ---------------------------------------------------------

const NAMES = {
  ps: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'PS', 'Touchpad'],
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right', 'Xbox', 'Share'],
  generic: ['A', 'B', 'X', 'Y', 'L1', 'R1', 'L2', 'R2', 'Select', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'Home', 'Pad'],
};
// Short text for each button (PlayStation face buttons use the symbols).
const SHORT = {
  ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'CREATE', 'OPTIONS', 'L3', 'R3', '↑', '↓', '←', '→', 'PS', 'PAD'],
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'LS', 'RS', '↑', '↓', '←', '→', 'XBOX', 'SHARE'],
  generic: ['A', 'B', 'X', 'Y', 'L1', 'R1', 'L2', 'R2', 'SELECT', 'START', 'L3', 'R3', '↑', '↓', '←', '→', 'HOME', 'PAD'],
};

export const PAD_NAME = { ps: 'PlayStation controller', xbox: 'Xbox controller', generic: 'Controller' };

export const buttonName = (kind, i) => (NAMES[kind] || NAMES.generic)[i] ?? `Button ${i}`;
export const buttonText = (kind, i) => (SHORT[kind] || SHORT.generic)[i] ?? `B${i}`;

// PlayStation face symbols, drawn (the font's ✕ ○ □ △ vary too much).
const PS_FACE = {
  0: '<path d="M7 7l10 10M17 7 7 17"/>',
  1: '<circle cx="12" cy="12" r="5.6"/>',
  2: '<rect x="6.6" y="6.6" width="10.8" height="10.8"/>',
  3: '<path d="M12 5.6 18.4 16.8H5.6z"/>',
};
const FACE_CLASS = ['s', 'e', 'w', 'n']; // south / east / west / north: colour hints in CSS
const DPAD = { 12: 'M12 6.5 17.5 14h-11z', 13: 'M12 17.5 6.5 10h11z', 14: 'M6.5 12 14 6.5v11z', 15: 'M17.5 12 10 17.5v-11z' };

/** HTML glyph for button `i` on a pad of `kind`. */
export function glyph(kind, i, cls = '') {
  const name = buttonName(kind, i);
  if (i <= 3) {
    const face = FACE_CLASS[i];
    if (kind === 'ps')
      return `<span class="pb pb-face pb-ps pb-${face} ${cls}" role="img" aria-label="${name}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PS_FACE[i]}</svg></span>`;
    return `<span class="pb pb-face pb-${kind} pb-${face} ${cls}" role="img" aria-label="${name}"><b>${buttonText(kind, i)}</b></span>`;
  }
  if (DPAD[i]) return `<span class="pb pb-dpad ${cls}" role="img" aria-label="D-pad ${name}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="f" d="${DPAD[i]}"/></svg></span>`;
  const t = buttonText(kind, i);
  const shape = i === 6 || i === 7 ? 'pb-trig' : i === 4 || i === 5 ? 'pb-bump' : i === 10 || i === 11 ? 'pb-stick' : 'pb-menu';
  return `<span class="pb ${shape} ${cls}" role="img" aria-label="${name}"><b>${t}</b></span>`;
}

/** The left stick, as a glyph (steer). */
export function stickGlyph(dir = '', cls = '') {
  const arrow = { left: 'M6.2 12l6-4.6v9.2z', right: 'M17.8 12l-6-4.6v9.2z', up: 'M12 6.2l4.6 6H7.4z', down: 'M12 17.8l4.6-6H7.4z' }[dir] || '';
  return `<span class="pb pb-stick-l ${cls}" role="img" aria-label="Left stick${dir ? ` ${dir}` : ''}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.2"/>${arrow ? `<path class="f" d="${arrow}"/>` : '<circle class="f" cx="12" cy="12" r="2.6"/>'}</svg></span>`;
}

/** A keyboard key cap. */
export function keyGlyph(label, cls = '') {
  const wide = label.length > 2 ? ' wide' : '';
  const arrows = { '←': 'M15 5.5 8.5 12l6.5 6.5', '→': 'M9 5.5l6.5 6.5L9 18.5', '↑': 'M5.5 15 12 8.5l6.5 6.5', '↓': 'M5.5 9 12 15.5 18.5 9' };
  const inner = arrows[label]
    ? `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${arrows[label]}"/></svg>`
    : `<b>${label.replace(/[&<>"]/g, '')}</b>`;
  const aria = { '←': 'Left arrow', '→': 'Right arrow', '↑': 'Up arrow', '↓': 'Down arrow' }[label] || label;
  return `<kbd class="kb${wide} ${cls}" aria-label="${aria}">${inner}</kbd>`;
}

/** Keyboard layout (fixed: Input.js owns it), for the Controls page and hints. */
export const KEYBOARD = [
  { id: 'steer', label: 'Steer', keys: [['A', 'D'], ['←', '→']] },
  { id: 'throw', label: 'Throw', keys: [['Space'], ['Click']] },
  { id: 'boost', label: 'Boost', keys: [['W'], ['↑']] },
  { id: 'brake', label: 'Brake', keys: [['S'], ['↓']] },
  { id: 'camera', label: 'Camera', keys: [['C']] },
  { id: 'pause', label: 'Pause', keys: [['Esc'], ['Ctrl', 'P']] },
  { id: 'music', label: 'Next track', keys: [['Tab']] },
  { id: 'mute', label: 'Mute', keys: [['M']] },
  { id: 'volume', label: 'Volume', keys: [['+', '−']] },
];

/** On-screen touch buttons (ui/TouchControls.js). */
export const TOUCH = [
  { id: 'steer', label: 'Steer', keys: [':left', ':right'] }, // ':name' = an icon
  { id: 'throw', label: 'Throw', keys: ['THROW'] },
  { id: 'boost', label: 'Boost', keys: ['BOOST'] },
  { id: 'brake', label: 'Brake', keys: ['BRAKE'] },
  { id: 'camera', label: 'Camera', keys: ['CAM'] },
  { id: 'pause', label: 'Pause', keys: [':pause'] },
];
