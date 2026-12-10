// End of shift = tomorrow's front page. A generated headline about what
// happened, the numbers as a ledger, the rating as a rubber stamp, and the
// last frame of the shift showing through the photo window. A failed shift
// prints a different, unmistakable page (black EXTRA banner, red stamp,
// the photo in grey).
//
// Buttons (DOM/focus order): next (data-act next, primary), upgrades, board, quit.
import { esc, masthead, money, stamp, stars, wire } from '../gazette/paper.js';
import { icon } from '../gazette/icons.js';
import { frontPage } from '../gazette/headlines.js';

export function Summary({ result: r, level, levelIndex = 0, vehicle, chronicle = {}, campaignComplete, rank, newBest, issue = 1, onNext, onUpgrades, onLeaderboard, onQuit }) {
  const fp = frontPage({ result: r, level, vehicle, chronicle, campaignComplete });
  const fail = !r.success;
  const el = document.createElement('div');
  el.className = `screen gz gz-summary${fail ? ' fail' : ''}${fp.tone === 'mixed' ? ' mixed' : ''}`;
  el.dataset.screen = 'summary';

  const ranked = rank != null && rank >= 0 && r.score > 0;
  const nextLabel = campaignComplete ? 'Play Again' : r.success ? 'Next Shift' : 'Retry Shift';
  const nextAside = campaignComplete ? 'From the top' : r.success ? `Level ${Math.min(6, levelIndex + 2)}` : `Level ${levelIndex + 1}, again`;
  const net = +r.net || 0;
  const rating = (+r.stars || 0).toFixed(1);
  const stampHtml = fail
    ? stamp(r.endReason === 'stars' ? 'Deactivated' : r.endReason === 'fatal' ? 'Wrecked' : 'Late', { tone: 'red', tilt: -11, sub: `Rated ${rating}`, cls: 'gz-big-stamp' })
    : stamp(`${stars(r.stars, 'gz-stamp-stars')}`, { tone: r.stars >= 4 ? 'green' : 'red', tilt: -7, sub: `Rated ${rating} of 5`, cls: 'gz-big-stamp' });

  const row = (label, value, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th><td>${value}</td></tr>`;
  const missedNote = r.missed ? ` (${r.missed} missed)` : '';
  el.innerHTML = `
    <article class="gz-front gz-paper">
      ${masthead({ issue, extra: fail ? 'Extra edition' : 'Morning edition', small: true })}
      <p class="gz-banner">${icon(fail ? 'warn' : 'check')}<span>${esc(fp.kicker)}</span></p>
      <h1 class="gz-headline xl" data-headline>${esc(fp.headline)}</h1>
      <p class="gz-deck">${esc(fp.deck)}</p>
      <div class="gz-front-grid">
        <figure class="gz-front-photo">
          <div class="gz-window" aria-hidden="true"></div>
          ${stampHtml}
          <figcaption>${icon('camera')}<span>${esc(level?.name?.replace(/^Level\s*\d+\s*[—-]\s*/, '') || '')}, end of shift. ${esc(vehicle?.driver || '')} on ${esc((vehicle?.vehicle || '').toLowerCase())}.</span></figcaption>
        </figure>
        <div class="gz-front-numbers">
          <h3 class="gz-rule-title">The takings</h3>
          <table class="gz-ledger">
            ${row('Base pay', money(r.basePay))}
            ${row(`Tips <small>(${r.perfect | 0} perfect)</small>`, money(r.tips))}
            ${row(`Penalties <small>${missedNote}</small>`, money(-(+r.penalties || 0)), 'neg')}
            ${row('Net earnings', money(net), `total${net < 0 ? ' neg' : ''}`)}
          </table>
          <h3 class="gz-rule-title">The box score</h3>
          <table class="gz-ledger box">
            ${row('Delivered', `${r.delivered | 0} <small>of ${r.target ?? '?'}</small>`)}
            ${row('Best run', `${r.bestCombo | 0} in a row`)}
            ${chronicle.mailbox ? row('Mailbox bonus', chronicle.mailbox) : ''}
            ${chronicle.windows ? row('Windows broken', chronicle.windows, 'neg') : ''}
            ${r.nearMisses ? row('Close calls', r.nearMisses | 0) : ''}
            ${row('Score', Math.round(r.score || 0).toLocaleString('en-US'), 'total')}
          </table>
          ${ranked ? `<p class="gz-ranked">${icon('trophy')}<span>${r.success ? 'New high score' : 'Still made the board'}: <b>No. ${rank + 1}</b> on the leaderboard</span></p>` : ''}
          ${newBest && !ranked ? `<p class="gz-ranked">${icon('star')}<span>Your best on this street.</span></p>` : ''}
        </div>
        <div class="gz-front-story"><p><span class="gz-dropcap">${esc(fp.story.charAt(0))}</span>${esc(fp.story.slice(1))}</p></div>
      </div>
      <nav class="gz-front-actions" aria-label="What next">
        <button type="button" class="gz-btn primary" data-act="next"><span class="gz-btn-kicker">${esc(nextAside)}</span><span class="gz-btn-label">${esc(nextLabel)}</span>${icon('next', 'gz-btn-ico')}</button>
        <button type="button" class="gz-chip" data-act="upgrades">${icon('wrench')}<span>Upgrades</span></button>
        <button type="button" class="gz-chip" data-act="board">${icon('trophy')}<span>Leaderboard</span></button>
        <button type="button" class="gz-chip" data-act="quit">${icon('back')}<span>Main Menu</span></button>
      </nav>
    </article>`;
  wire(el, { next: onNext, upgrades: onUpgrades, board: onLeaderboard, quit: onQuit });
  return el;
}
