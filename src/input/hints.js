// Button hints for the device in hand (input/device.js):
//   hint('throw')           -> HTML: the pad's own button / the key cap / the touch button
//   hint('steer', 'left')   -> stick-left glyph, the A / ← key, the left touch button
//   hintText('camera')      -> plain text ("△", "C", "CAM") for text-only places
//   menuHint()              -> HTML footer line: how to move / choose / go back
import { device } from './device.js';
import { DEFAULT_PAD, glyph, keyGlyph, stickGlyph, buttonText } from './buttons.js';
import { icon } from '../ui/gazette/icons.js';

const KEYS = {
  throw: ['Space'],
  boost: ['↑'],
  brake: ['↓'],
  camera: ['C'],
  pause: ['Esc'],
  music: ['Tab'],
  mute: ['M'],
  back: ['Esc'],
  choose: ['Enter'],
};
const TOUCH = { throw: 'THROW', boost: 'BOOST', brake: 'BRAKE', camera: 'CAM', pause: ':pause', music: '', mute: '', back: 'Back', choose: 'Tap' };

const touchCap = (t) => (t.startsWith(':') ? `<kbd class="kb tc">${icon(t.slice(1))}</kbd>` : `<kbd class="kb tc wide"><b>${t}</b></kbd>`);

function padButton(action) {
  const pad = device.pad;
  if (action === 'choose') return 0;
  if (action === 'back') return 1;
  return pad?.bindings?.[action] ?? DEFAULT_PAD[action];
}

export function hint(action, dir = '') {
  const s = device.scheme;
  if (action === 'steer') {
    if (s === 'gamepad') return stickGlyph(dir);
    if (s === 'touch') return touchCap(`:${dir || 'left'}`);
    return dir === 'right' ? keyGlyph('D') : dir === 'left' ? keyGlyph('A') : `${keyGlyph('A')}${keyGlyph('D')}`;
  }
  if (s === 'gamepad') return glyph(device.kind, padButton(action));
  if (s === 'touch') return TOUCH[action] ? touchCap(TOUCH[action]) : '';
  return (KEYS[action] || []).map((k) => keyGlyph(k)).join('');
}

export function hintText(action) {
  const s = device.scheme;
  if (s === 'gamepad') return buttonText(device.kind, padButton(action));
  if (s === 'touch') return (TOUCH[action] || '').replace(/^:/, '').toUpperCase();
  return (KEYS[action] || [''])[0];
}

/** The menu footer line for the device in hand. */
export function menuHint() {
  const s = device.scheme;
  if (s === 'gamepad') return `<span>${stickGlyph()} move</span><span>${hint('choose')} select</span><span>${hint('back')} back</span>`;
  if (s === 'touch') return '<span>Tap to choose</span>';
  return `<span>${keyGlyph('↑')}${keyGlyph('↓')} move</span><span>${keyGlyph('Enter')} select</span><span>${keyGlyph('Esc')} back</span>`;
}
