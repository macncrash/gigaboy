// Title screen: the Gazette's front page over the live street (game/Attract).
// Focus order = DOM order: Start Shift, Route map, Upgrades, Leaderboard, Settings.
import { esc, indexButton, masthead, money, page, stars, streetName, wire } from '../gazette/paper.js';
import { icon, moodIcon } from '../gazette/icons.js';
import { clean } from '../gazette/headlines.js';

const MOOD = { golden_morning: 'Golden morning', noon: 'High noon', sunset: 'Sunset', overcast_rain: 'Rain', night: 'Night', bizarro_dusk: 'Bizarro dusk' };
const clock = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

export function MainMenu({ profile, level, levelIndex, levelCount = 6, reached = 0, best = null, vehicle, onStart, onRoute, onUpgrades, onLeaderboard, onSettings }) {
  const street = streetName(level.name);
  const item = clean(level.item);
  const sides = level.deliverSide == null ? 'both sides of the street' : 'one side of the street';
  const open = Math.min(levelCount, reached + 1);
  const head = masthead({ issue: levelIndex + 1, extra: 'Price: one tip' });
  const body = `
    <section class="gz-lead">
      <p class="gz-kicker">${icon(moodIcon(level.preset))}<span>Today's route · Level ${levelIndex + 1} · ${esc(MOOD[level.preset] || 'Fair')}</span></p>
      <h2 class="gz-headline">${esc(street)} awaits ${level.target} ${esc(item)}</h2>
      <p class="gz-standfirst">${clock(level.timeLimit)} on the clock, ${sides}${level.invertSteer ? ', and the controls are mirrored' : ''}.${best ? ` Your best here: ${money(best.net)}.` : ''}</p>
    </section>
    <nav class="gz-index" aria-label="Main menu">
      <p class="gz-index-title">In this issue</p>
      ${indexButton({ act: 'start', kicker: 'A1 · Clock in', label: 'Start Shift', aside: `${esc(vehicle?.driver || 'Courier')} · ${esc(street)}`, glyph: 'play', primary: true })}
      ${indexButton({ act: 'route', kicker: 'A2 · Metro', label: 'Route Map', aside: `${open} of ${levelCount} streets open`, glyph: 'map' })}
      ${indexButton({ act: 'upgrades', kicker: 'B1 · Classifieds', label: 'Upgrades', aside: `${money(profile.tips)} banked`, glyph: 'wrench' })}
      ${indexButton({ act: 'leaderboard', kicker: 'C1 · Sports', label: 'Leaderboard', aside: 'Standings', glyph: 'trophy' })}
      ${indexButton({ act: 'settings', kicker: 'D4 · Notices', label: 'Settings', aside: 'Sound, camera, quality', glyph: 'gear' })}
    </nav>
    <footer class="gz-foot">
      <span class="gz-foot-rating">${stars(profile.starRating)}<small>Courier rating ${(+profile.starRating || 0).toFixed(1)}</small></span>
      <span class="gz-keys">Arrows move · Enter selects · Esc goes back</span>
    </footer>`;
  const caption = `<b>On the beat.</b> ${esc(vehicle?.driver || 'Our courier')} rides ${esc(street)}. <span class="gz-live">Live</span>`;
  const el = page({ id: 'main', head, body, caption });
  wire(el, { start: onStart, route: onRoute, upgrades: onUpgrades, leaderboard: onLeaderboard, settings: onSettings });
  return el;
}
