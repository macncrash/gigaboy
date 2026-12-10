// Personnel: the courier's byline (name ≤ 12: A-Z 0-9 space - . !) and the
// permanent courier ID. Asked once, the first time a shift is started; can be
// changed any time from the Leaderboard (the ID never changes).
//
// Three ways in, all on the same field:
//   keyboard / touch   type into it (Enter = done)
//   controller         a letter wheel: up / down pick a letter, right adds it,
//                      left deletes, Cross = done, Circle = back / Later
//                      (never saves what is half typed). Gamepad.js sends 'gb:wheel'
//                      events to the focused [data-wheel] element.
//
//   NameEntry({ profile, first, onDone(name), onBack }) -> element
import { chip, esc, page, sectionHead, wire } from '../gazette/paper.js';
import { icon } from '../gazette/icons.js';
import { NAME_MAX, cleanName, nameChar, shortId } from '../../data/profile.js';
import { device } from '../../input/device.js';
import { hint } from '../../input/hints.js';
import { B, glyph } from '../../input/buttons.js';

export const WHEEL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.! ';

export function NameEntry({ profile, first = false, onDone, onBack }) {
  const head = sectionHead({
    section: 'Section A3 · Personnel',
    title: first ? 'Your byline' : 'Change byline',
    glyph: 'user',
    deck: first
      ? 'Before your first shift: what should the paper call you? Up to 12 letters or numbers. Names need not be unique; your courier ID is what is yours.'
      : 'Up to 12 letters or numbers. Your courier ID stays the same.',
  });
  const start = profile.name && profile.name !== 'YOU' ? profile.name : '';
  const body = `
    <div class="gz-namebox">
      <label class="gz-name-label" for="gz-name">Name</label>
      <input id="gz-name" class="gz-name-input" data-name data-wheel maxlength="${NAME_MAX}" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" value="${esc(start)}" placeholder="YOUR NAME" aria-describedby="gz-wheel-help" />
      <div class="gz-wheel" aria-hidden="true">
        <span class="gz-wheel-up">${icon('up')}</span>
        <b class="gz-wheel-letter" data-letter>A</b>
        <span class="gz-wheel-down">${icon('down')}</span>
      </div>
      <p class="gz-wheel-help" id="gz-wheel-help" data-help></p>
      <p class="gz-name-id">${icon('pin')}<span>Courier ID <b>${esc(shortId(profile.id))}</b> · permanent, kept on this device</span></p>
    </div>
    <div class="gz-actions">
      <button type="button" class="gz-chip primary-chip" data-act="done">${icon('check')}<span>Done</span></button>
      ${first ? chip({ act: 'skip', label: 'Later: ride as YOU', glyph: 'next', cls: 'quiet', attrs: 'data-pad-back' }) : chip({ act: 'back', label: 'Back', glyph: 'back', attrs: 'data-pad-back' })}
    </div>`;
  const el = page({ id: 'name', head, body, wide: false });
  el.dataset.padLinear = '';
  const input = el.querySelector('[data-name]');
  const letterEl = el.querySelector('[data-letter]');
  const help = el.querySelector('[data-help]');
  let li = 0; // wheel position

  const showLetter = () => {
    const ch = WHEEL[li];
    letterEl.textContent = ch === ' ' ? '␣' : ch;
    letterEl.classList.remove('tick');
    void letterEl.offsetWidth;
    letterEl.classList.add('tick');
  };
  const renderHelp = () => {
    help.innerHTML = device.isPad
      ? `<span>${glyph(device.kind, B.up)}${glyph(device.kind, B.down)} letter</span><span>${glyph(device.kind, B.right)} add</span><span>${glyph(device.kind, B.left)} delete</span><span>${hint('choose')} done</span><span>${hint('back')} back</span>`
      : device.isTouch
        ? '<span>Tap the field to type</span>'
        : '<span>Type your name · Enter when done</span>';
  };
  const offDevice = device.onChange(() => el.isConnected && renderHelp());

  const sanitize = () => {
    const v = [...input.value].map(nameChar).join('').replace(/^ +/, '').replace(/ {2,}/g, ' ').slice(0, NAME_MAX);
    if (v !== input.value) input.value = v;
  };
  input.addEventListener('input', sanitize);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      done();
    } else if (e.key === 'ArrowDown') {
      // Out of the field to the buttons (left / right still move the caret).
      e.preventDefault();
      el.querySelector('[data-act="done"]')?.focus();
    }
  });
  // Esc (anywhere on the page) = Later / Back, never a half-typed save; up
  // from the buttons goes back into the field.
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      (first ? skip : back)();
    } else if (e.key === 'ArrowUp' && e.target !== input && e.target.closest?.('.gz-actions')) {
      e.preventDefault();
      input.focus();
    }
  });
  input.addEventListener('gb:wheel', (e) => {
    const dir = e.detail?.dir;
    if (dir === 'up' || dir === 'down') {
      li = (li + (dir === 'up' ? 1 : -1) + WHEEL.length) % WHEEL.length;
      showLetter();
    } else if (dir === 'right') {
      if (input.value.length < NAME_MAX && !(WHEEL[li] === ' ' && (!input.value || input.value.endsWith(' ')))) input.value += nameChar(WHEEL[li]) || ' ';
    } else if (dir === 'left') {
      input.value = input.value.slice(0, -1);
    } else if (dir === 'ok') done();
    el.classList.toggle('typed', !!input.value);
  });

  function done() {
    const v = cleanName(input.value);
    offDevice();
    onDone?.(v || 'YOU');
  }
  function skip() {
    offDevice();
    onDone?.(profile.name || 'YOU');
  }
  function back() {
    offDevice();
    onBack?.();
  }
  wire(el, { done, skip, back });
  el.unmount = offDevice;
  // Where focus starts: the field (pad / keyboard); on touch, Done (no surprise keyboard).
  el.focusFirst = () => (device.isTouch ? el.querySelector('[data-act="done"]') : input);
  showLetter();
  renderHelp();
  return el;
}
