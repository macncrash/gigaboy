// Shared building blocks for "The GIGaBOY Gazette": every screen is a page of
// a local newspaper laid over the live street (the street is the front-page
// photo). Screens are plain DOM: every actionable element is a real <button>
// or <input>, in DOM order = focus order.
//
//   page({ id, head, body, caption, wide })  -> HTMLElement (.screen.gz)
//     head     masthead / section header HTML (top of the paper column)
//     body     the page content HTML
//     caption  photo caption HTML (sits on the live street), optional
//     wide     a wider paper column (route map, garage, classifieds ...)
import { icon } from './icons.js';
import { wordmark } from './wordmark.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function today() {
  const d = new Date();
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "Level 3 — Both-Sides Boulevard" -> "Both-Sides Boulevard" */
export const streetName = (name = '') => String(name).replace(/^Level\s*\d+\s*[—-]\s*/, '');

/** Edition line under the masthead. */
export function dateline({ issue = 1, extra = '' } = {}) {
  return `<div class="gz-dateline"><span>Vol. ${ROMAN[Math.min(10, Math.max(1, issue))] || issue}</span><span>${esc(today())}</span><span>${extra || 'One tip'}</span></div>`;
}

/** The full masthead (title screen, summary). */
export function masthead({ issue = 1, extra = '', small = false } = {}) {
  return `<header class="gz-mast${small ? ' small' : ''}">
    <div class="gz-mast-ears"><span class="ear l">All the orders<br>fit to throw</span><span class="ear r">Late<br>edition</span></div>
    <div class="gz-mast-title"><span class="gz-the">The</span>${wordmark({ cls: 'gz-wm' })}<span class="gz-gazette">Gazette</span></div>
    ${dateline({ issue, extra })}
  </header>`;
}

/** A section front for inner pages: small masthead line + section title. */
export function sectionHead({ section, title, deck = '', glyph = '' }) {
  return `<header class="gz-section">
    <div class="gz-section-strip"><span class="gz-mini">The ${wordmark({ cls: 'gz-wm-mini', plate: false })} Gazette</span><span class="gz-sec-name">${esc(section)}</span></div>
    <h1 class="gz-section-title">${glyph ? icon(glyph, 'gz-sec-ico') : ''}<span>${esc(title)}</span></h1>
    ${deck ? `<p class="gz-deck">${deck}</p>` : ''}
  </header>`;
}

/** Five ink stars, partially filled to `n` (0..5). */
export function stars(n, cls = '') {
  let html = '';
  for (let i = 0; i < 5; i++) {
    const f = Math.max(0, Math.min(1, n - i));
    html += `<i class="gz-star" style="--f:${Math.round(f * 100)}%">${icon('star')}</i>`;
  }
  return `<span class="gz-stars ${cls}" role="img" aria-label="${(+n || 0).toFixed(1)} of 5 stars">${html}</span>`;
}

/** A rubber stamp. tone: 'red' | 'ink' | 'green' | 'blue' */
export function stamp(text, { tone = 'red', sub = '', tilt = -8, cls = '' } = {}) {
  return `<div class="gz-stamp ${tone} ${cls}" style="--tilt:${tilt}deg"><b>${text}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
}

/** Money as the paper prints it: $12.50 / −$4.00 */
export function money(v, { sign = false } = {}) {
  const n = +v || 0;
  const s = `$${Math.abs(n).toFixed(2)}`;
  // U+2060 WORD JOINER: the sign never ends a line without its amount.
  return n < 0 ? `−\u2060${s}` : sign && n > 0 ? `+\u2060${s}` : s;
}

/** Index button (a line of the front-page "In this issue" box). */
export function indexButton({ act, kicker, label, aside = '', glyph = 'next', primary = false, disabled = false }) {
  return `<button type="button" class="gz-btn${primary ? ' primary' : ''}" data-act="${act}"${disabled ? ' disabled' : ''}>
    <span class="gz-btn-kicker">${esc(kicker)}</span>
    <span class="gz-btn-label">${esc(label)}</span>
    ${aside ? `<span class="gz-btn-aside">${aside}</span>` : ''}
    ${icon(glyph, 'gz-btn-ico')}
  </button>`;
}

/** Small boxed button (Back, toggles). Text content stays plain for the harness. */
export function chip({ act, label, glyph = '', cls = '', attrs = '' }) {
  return `<button type="button" class="gz-chip ${cls}" data-act="${act}" ${attrs}>${glyph ? icon(glyph) : ''}<span>${esc(label)}</span></button>`;
}

/** Build a page element. */
export function page({ id, head = '', body = '', caption = '', wide = false, cls = '' }) {
  const el = document.createElement('div');
  el.className = `screen gz gz-${id}${wide ? ' wide' : ''}${cls ? ` ${cls}` : ''}`;
  el.dataset.screen = id;
  el.innerHTML = `
    <div class="gz-head gz-paper">${head}</div>
    <div class="gz-photo" aria-hidden="${caption ? 'false' : 'true'}">${caption ? `<p class="gz-caption">${caption}</p>` : ''}</div>
    <div class="gz-body gz-paper">${body}</div>`;
  return el;
}

/** Wire [data-act] buttons to handlers: { act: fn }. */
export function wire(el, handlers) {
  for (const b of el.querySelectorAll('[data-act]')) {
    const fn = handlers[b.dataset.act];
    if (fn) b.addEventListener('click', (e) => fn(e, b));
  }
  return el;
}

// Inline SVG filters used by stamps and the halftone photo frame. Added once
// to the document (no external file).
export function installPaperDefs() {
  if (document.getElementById('gz-defs')) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'gz-defs';
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'absolute';
  svg.innerHTML = `
    <filter id="gz-rough" x="-6%" y="-10%" width="112%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="11" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.07 0.5" numOctaves="2" seed="4" result="m"/>
      <feColorMatrix in="m" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.5" result="speck"/>
      <feComposite in="d" in2="speck" operator="in"/>
    </filter>`;
  document.body.appendChild(svg);
}
