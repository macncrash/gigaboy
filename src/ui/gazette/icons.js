// Inline SVG icon set for every screen and the HUD (no emoji, no image files).
// Drawn on a 24x24 grid in "newspaper ink": 2 px strokes in currentColor,
// solid shapes where a stroke would be too thin to read at 14 px.
//   icon('box')            -> '<svg class="gi" ...>'
//   icon('star', 'big')    -> extra class names
const S = (d) => `<path d="${d}"/>`; // stroked path
const F = (d) => `<path class="f" d="${d}"/>`; // filled path

const ICONS = {
  // orders / bag / restock
  box: S('M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z') + S('M3 7.5 12 12l9-4.5M12 12v9M7.5 5.3l9 4.5'),
  bag: S('M4.5 8.5h15l-1.2 12h-12.6z') + S('M8.5 8.5V6.5a3.5 3.5 0 0 1 7 0v2') + S('M8 13h8'),
  bolt: F('M13.5 2 4.5 13.5h6.2L9.8 22l9.7-12.3h-6.4z'),
  clock: '<circle cx="12" cy="12" r="9"/>' + S('M12 6.8V12l3.4 2.2'),
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="1.5"/><circle cx="12" cy="12" r="3"/>' + S('M5.5 9v0M18.5 15v0'),
  star: F('M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5L2.6 9.4l6.5-.8z'),
  starOpen: S('M12 3.4l2.6 5.4 5.9.7-4.4 4.1 1.1 5.9L12 16.6l-5.2 2.9 1.1-5.9-4.4-4.1 5.9-.7z'),
  flame: F('M12 22c4.1 0 7-2.8 7-6.9 0-3.4-2.2-5.7-3.8-7.9-.5 2-1.5 3.1-2.6 3.5.3-3.4-1-6.3-3.6-8.2.1 4.1-3.9 6.5-3.9 12.6C5.1 19.2 7.9 22 12 22z'),
  shield: S('M12 2.8 19.5 5.6v5.8c0 4.8-3.2 8.3-7.5 9.8-4.3-1.5-7.5-5-7.5-9.8V5.6z') + S('M8.5 12l2.5 2.5 4.5-5'),
  magnet: S('M6 3.5v7.5a6 6 0 0 0 12 0V3.5') + S('M10 3.5v7.5a2 2 0 0 0 4 0V3.5') + S('M6 7h4M14 7h4'),
  can: '<rect x="7" y="4.5" width="10" height="16.5" rx="2"/>' + S('M9 2.5h6') + F('M12.6 8 9.6 12.8h2.2l-.6 3.8 3.2-4.9h-2.2z'),
  warn: S('M12 3.2 21.8 20H2.2z') + S('M12 9.5v4.5') + F('M10.8 16.3h2.4v2.4h-2.4z'),
  window: '<rect x="4" y="3" width="16" height="18" rx="1"/>' + S('M12 3v18M4 12h16') + S('M7 5.5l2.6 3.2-1.8 2.2 3 2.6'),
  train: '<rect x="5" y="3" width="14" height="14" rx="3"/>' + S('M5 10.5h14M8.5 21l2-4M15.5 21l-2-4') + F('M7.8 12.6h2.4v2.4H7.8zM13.8 12.6h2.4v2.4h-2.4z'),
  gate: S('M4 21V9') + S('M4 11h17v4H4z') + S('M8.5 11 6.5 15M13 11l-2 4M17.5 11l-2 4'),
  mailbox: S('M3.5 11a4 4 0 0 1 8 0v7h-8z') + S('M7.5 7h9a4 4 0 0 1 4 4v7h-9M12 18v4') + S('M15 3.5v4.5M15 3.5h3.5v2.2H15'),
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>' + F('M10.4 10.4h3.2v3.2h-3.2z'),
  wrench: S('M14.8 4.2a4.6 4.6 0 0 0-5.6 5.9L3.5 15.8a1.9 1.9 0 0 0 0 2.7l2 2a1.9 1.9 0 0 0 2.7 0l5.7-5.7a4.6 4.6 0 0 0 5.9-5.6l-2.8 2.8-2.6-.6-.6-2.6z'),
  trophy: S('M8 3h8v6.5a4 4 0 0 1-8 0z') + S('M8 5H4.5v1.2A3.8 3.8 0 0 0 8 10M16 5h3.5v1.2A3.8 3.8 0 0 1 16 10M12 13.5V17M8 21h8M9.5 17h5v4h-5z'),
  gear: '<circle cx="12" cy="12" r="3.2"/>' + S('M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1') + '<circle cx="12" cy="12" r="6.6"/>',
  map: S('M3 6.2 9 3.5l6 2.7 6-2.7v14.3L15 20.5l-6-2.7-6 2.7z') + S('M9 3.5v14.3M15 6.2v14.3'),
  pin: S('M12 21.5s6.8-6.3 6.8-11.6a6.8 6.8 0 0 0-13.6 0c0 5.3 6.8 11.6 6.8 11.6z') + '<circle cx="12" cy="9.8" r="2.4"/>',
  left: S('M15 4.5 7.5 12l7.5 7.5'),
  right: S('M9 4.5l7.5 7.5L9 19.5'),
  up: S('M4.5 15 12 7.5l7.5 7.5'),
  down: S('M4.5 9 12 16.5 19.5 9'),
  back: S('M10 5.5 3.5 12l6.5 6.5M3.5 12h17'),
  next: S('M14 5.5l6.5 6.5-6.5 6.5M20.5 12h-17'),
  play: F('M7 3.8 20 12 7 20.2z'),
  pause: F('M6 4h4.2v16H6zM13.8 4H18v16h-4.2z'),
  sound: F('M3.5 9h4l5.5-4.5v15L7.5 15h-4z') + S('M16 8.6a5 5 0 0 1 0 6.8M18.6 6a8.6 8.6 0 0 1 0 12'),
  mute: F('M3.5 9h4l5.5-4.5v15L7.5 15h-4z') + S('M16 9.2l5 5.6M21 9.2l-5 5.6'),
  music: S('M9 18V5.5l11-2.2v12.5') + '<circle cx="6.2" cy="18" r="2.8"/><circle cx="17.2" cy="15.8" r="2.8"/>',
  camera: S('M3 7.5h4l2-3h6l2 3h4v12.5H3z') + '<circle cx="12" cy="13.5" r="3.8"/>',
  check: S('M4 12.5l5 5L20 6.5'),
  x: S('M6 6l12 12M18 6 6 18'),
  lock: '<rect x="5" y="10.5" width="14" height="10.5" rx="1.5"/>' + S('M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2.5'),
  wind: S('M3 8.5h10.5a3 3 0 1 0-3-3M3 12.5h15a3 3 0 1 1-3 3M3 16.5h7'),
  skull: S('M12 3a7.8 7.8 0 0 0-7.8 7.8c0 2.9 1.5 4.6 3 5.6V20h9.6v-3.6c1.5-1 3-2.7 3-5.6A7.8 7.8 0 0 0 12 3z') + F('M7.8 10h3v3h-3zM13.2 10h3v3h-3z') + S('M10.5 20v-2M13.5 20v-2'),
  burst: F('M12 1.8l2.2 5.6 5.3-2.6-2.4 5.4 5.6 2-5.6 2 2.4 5.4-5.3-2.6L12 22.2 9.8 17l-5.3 2.6 2.4-5.4-5.6-2 5.6-2-2.4-5.4 5.3 2.6z'),
  mirror: S('M4 8h13.5l-3.2-3.2M20 16H6.5l3.2 3.2'),
  hand: S('M8 11.5V5.2a1.6 1.6 0 0 1 3.2 0v5.3M11.2 10V3.8a1.6 1.6 0 0 1 3.2 0V10M14.4 10V5.4a1.6 1.6 0 0 1 3.2 0v8.4c0 4.4-2.6 7.2-6.4 7.2-3 0-4.6-1.6-6.2-4.6L3.6 13a1.6 1.6 0 0 1 2.7-1.6L8 13.8'),
  pad: S('M7.5 7h9a4.6 4.6 0 0 1 4.5 3.8l1 6a2.6 2.6 0 0 1-4.6 2l-2.2-2.8H8.8l-2.2 2.8a2.6 2.6 0 0 1-4.6-2l1-6A4.6 4.6 0 0 1 7.5 7z') + S('M7.5 10.2v3.6M5.7 12h3.6') + F('M15.4 9.6h1.8v1.8h-1.8zM17.4 11.8h1.8v1.8h-1.8z'),
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="1.5"/>' + F('M5 8.6h2v2H5zM8.6 8.6h2v2h-2zM12.2 8.6h2v2h-2zM15.8 8.6h2v2h-2zM5 12h2v2H5zM17 12h2v2h-2z') + S('M8.5 15.6h7'),
  user: '<circle cx="12" cy="8" r="4"/>' + S('M4 21a8 8 0 0 1 16 0'),
  globe: '<circle cx="12" cy="12" r="9"/>' + S('M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z'),
  road: S('M8 3 4 21M16 3l4 18') + S('M12 4v2.5M12 10v3M12 16.5v3.5'),
  // moods (route map)
  sun: '<circle cx="12" cy="12" r="4.3"/>' + S('M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7'),
  sunrise: S('M2.5 18h19M6 18a6 6 0 0 1 12 0') + S('M12 4.5v3.5M4.6 8.6l2.2 2.2M19.4 8.6l-2.2 2.2') + S('M8 21.5h8'),
  sunset: S('M2.5 15.5h19M6.5 15.5a5.5 5.5 0 0 1 11 0') + S('M12 3.5v3M5 7.5l1.8 1.8M19 7.5l-1.8 1.8') + S('M5 19h14M8.5 22h7'),
  rain: S('M7 14.8a4 4 0 0 1 .4-8 5.5 5.5 0 0 1 10.6 1.4 3.4 3.4 0 0 1-.4 6.6z') + S('M8.5 17.5 7.2 21M12.5 17.5 11.2 21M16.5 17.5 15.2 21'),
  moon: S('M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z') + F('M16.2 3.5l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z'),
  swirl: S('M12 12a2 2 0 1 1 2 2 4 4 0 1 1-4-4 6 6 0 1 1-6 6') + S('M20.5 4.5 17 8'),
};

const FILLED = new Set(['bolt', 'star', 'flame', 'play', 'pause', 'burst']);

/** Inline SVG markup for icon `name` (empty string if unknown). */
export function icon(name, cls = '') {
  const body = ICONS[name];
  if (!body) return '';
  const solid = FILLED.has(name) ? ' gi-solid' : '';
  return `<svg class="gi gi-${name}${solid}${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
}

export const ICON_NAMES = Object.keys(ICONS);

/** Mood icon for a level preset. */
export function moodIcon(preset) {
  return (
    { golden_morning: 'sunrise', noon: 'sun', sunset: 'sunset', overcast_rain: 'rain', night: 'moon', bizarro_dusk: 'swirl' }[preset] ||
    'sun'
  );
}

/** Power-up id -> icon (the data table's emoji are not used). */
export const POWERUP_ICON = { energy: 'can', star: 'star', cash: 'cash', shield: 'shield', magnet: 'magnet' };
