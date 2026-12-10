// Route map: the Metro section's index of today's six streets. Each stop is a
// button (locked ones are disabled) showing the mood, the job, and the best
// result filed so far. Focusing a stop previews that street live behind the
// page (onPreview); choosing it goes to the garage (onPick).
import { chip, esc, money, page, sectionHead, stamp, stars, streetName, wire } from '../gazette/paper.js';
import { icon, moodIcon } from '../gazette/icons.js';
import { clean } from '../gazette/headlines.js';

const MOOD = { golden_morning: 'Golden morning', noon: 'High noon', sunset: 'Sunset', overcast_rain: 'Overcast, rain', night: 'Night', bizarro_dusk: 'Bizarro dusk' };
const clock = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

export function RouteMap({ levels, levelIndex, reached = 0, best = {}, onPick, onPreview, onBack }) {
  const stops = levels
    .map((l, i) => {
      const locked = i > reached;
      const b = best[i];
      const result = locked
        ? `<span class="gz-stop-lock">${icon('lock')}Finish level ${i} to open</span>`
        : b
          ? `<span class="gz-stop-best">${stars(b.stars)}<span>${b.success ? 'Best' : 'Tried'} ${money(b.net)} · ${b.delivered}/${b.target}</span></span>`
          : `<span class="gz-stop-best none">Not yet ridden</span>`;
      const sides = l.deliverSide == null ? 'both sides' : 'one side';
      return `<li class="${locked ? 'locked' : ''}${i === levelIndex ? ' current' : ''}">
        <button type="button" class="gz-stop" data-act="pick" data-i="${i}"${locked ? ' disabled aria-disabled="true"' : ''}>
          <span class="gz-stop-no"><b>${i + 1}</b></span>
          <span class="gz-stop-mood">${icon(moodIcon(l.preset))}${esc(MOOD[l.preset] || '')}</span>
          <span class="gz-stop-name">${esc(streetName(l.name))}</span>
          <span class="gz-stop-facts">${l.target} ${esc(clean(l.item))} · ${clock(l.timeLimit)} · ${sides}${l.trains ? ' · trains' : ''}${l.invertSteer ? ' · mirrored' : ''}</span>
          ${result}
          ${b?.success && b.stars >= 4.5 ? stamp('Top marks', { tone: 'green', tilt: 7, cls: 'gz-stop-stamp' }) : ''}
          ${locked ? stamp('Closed', { tone: 'ink', tilt: -6, cls: 'gz-stop-stamp' }) : ''}
        </button>
      </li>`;
    })
    .join('');
  const head = sectionHead({
    section: 'Section A2 · Metro',
    title: 'Route Map',
    glyph: 'map',
    deck: 'Six streets, one courier. Finish a shift to open the next street; ride any open street again for a better result.',
  });
  const body = `<ol class="gz-stops">${stops}</ol>
    <div class="gz-actions">${chip({ act: 'back', label: 'Back', glyph: 'back' })}</div>`;
  const el = page({ id: 'route', head, body, wide: true, caption: '<b>Preview.</b> Focus a street to see it live.' });
  wire(el, {
    pick: (e, b) => onPick(+b.dataset.i),
    back: onBack,
  });
  for (const b of el.querySelectorAll('.gz-stop:not([disabled])')) {
    const i = +b.dataset.i;
    b.addEventListener('focus', () => onPreview?.(i));
    b.addEventListener('pointerenter', () => onPreview?.(i));
  }
  return el;
}
