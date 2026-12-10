// Notices: settings. Every control is a button (segmented choices carry
// aria-pressed); onChange(key, value) applies + saves and returns the new
// state, and the page redraws its controls in place (focus is kept).
//   state: { muted, volume (0..1), track, camera: 'auto'|'chase'|'iso',
//            quality: 'auto'|'high'|'medium'|'low', tier, reduceMotion, touch }
import { chip, esc, page, sectionHead, wire } from '../gazette/paper.js';
import { icon } from '../gazette/icons.js';
import { hint } from '../../input/hints.js';

const seg = (key, value, options) =>
  `<div class="gz-seg" role="group">${options
    .map(([v, label]) => `<button type="button" class="gz-seg-btn" data-act="set" data-key="${key}" data-value="${v}" aria-pressed="${String(v) === String(value)}">${esc(label)}</button>`)
    .join('')}</div>`;

function rows(s) {
  const vol = Math.round((s.volume ?? 0.5) * 100);
  return `
    <div class="gz-set">
      <div class="gz-set-label">${icon(s.muted ? 'mute' : 'sound')}<span><b>Sound</b><small>Effects and music</small></span></div>
      ${seg('muted', s.muted, [[false, 'On'], [true, 'Off']])}
    </div>
    <div class="gz-set">
      <div class="gz-set-label">${icon('sound')}<span><b>Volume</b><small>${vol}%</small></span></div>
      <div class="gz-seg"><button type="button" class="gz-seg-btn" data-act="vol" data-value="-1" aria-label="Volume down">−</button><span class="gz-seg-val">${vol}%</span><button type="button" class="gz-seg-btn" data-act="vol" data-value="1" aria-label="Volume up">+</button></div>
    </div>
    <div class="gz-set">
      <div class="gz-set-label">${icon('music')}<span><b>Music</b><small>Now playing: ${esc(s.track || '—')}</small></span></div>
      <div class="gz-seg"><button type="button" class="gz-seg-btn" data-act="track">Next track</button></div>
    </div>
    <div class="gz-set">
      <div class="gz-set-label">${icon('camera')}<span><b>Camera</b><small>${hint('camera')} switches in play</small></span></div>
      ${seg('camera', s.camera, [['chase', 'Chase'], ['iso', 'Isometric'], ['auto', 'Auto']])}
    </div>
    <div class="gz-set">
      <div class="gz-set-label">${icon('gear')}<span><b>Quality</b><small>Now: ${esc(s.tier || 'high')}${s.quality === 'auto' ? ' (steps down if slow)' : ''}</small></span></div>
      ${seg('quality', s.quality, [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']])}
    </div>
    <div class="gz-set">
      <div class="gz-set-label">${icon('wind')}<span><b>Reduce motion</b><small>Steady menu camera, fewer animations</small></span></div>
      ${seg('reduceMotion', s.reduceMotion, [[true, 'On'], [false, 'Off']])}
    </div>`;
}

export function Settings({ state, onChange, onBack }) {
  let s = state;
  const head = sectionHead({ section: 'Section D4 · Notices', title: 'Settings', glyph: 'gear', deck: 'Changes are saved on this device and apply straight away.' });
  const body = `<div class="gz-setlist" data-rows>${rows(s)}</div>
    <div class="gz-actions">${chip({ act: 'back', label: 'Back', glyph: 'back' })}</div>`;
  const el = page({ id: 'settings', head, body, wide: true });
  const parse = (v) => (v === 'true' ? true : v === 'false' ? false : v);
  const redraw = () => {
    const a = document.activeElement;
    const key = a?.dataset?.act ? `${a.dataset.act}|${a.dataset.key || ''}|${a.dataset.value || ''}` : null;
    el.querySelector('[data-rows]').innerHTML = rows(s);
    bind();
    if (key) {
      const [act, k, v] = key.split('|');
      const sel = `[data-act="${act}"]${k ? `[data-key="${k}"]` : ''}${v ? `[data-value="${v}"]` : ''}`;
      el.querySelector(sel)?.focus({ preventScroll: true });
    }
  };
  const bind = () =>
    wire(el.querySelector('[data-rows]'), {
      set: (e, b) => {
        s = onChange(b.dataset.key, parse(b.dataset.value)) || s;
        redraw();
      },
      vol: (e, b) => {
        s = onChange('volume', Math.max(0, Math.min(1, Math.round(((s.volume ?? 0.5) + 0.1 * +b.dataset.value) * 10) / 10))) || s;
        redraw();
      },
      track: () => {
        s = onChange('track', null) || s;
        redraw();
      },
    });
  bind();
  wire(el.querySelector('.gz-actions'), { back: onBack });
  return el;
}
