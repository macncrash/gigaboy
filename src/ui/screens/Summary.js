// End of shift = tomorrow's front page. A generated headline about what
// happened, the numbers as a ledger, the rating as a rubber stamp, and the
// last frame of the shift showing through the photo window. A failed shift
// prints a different, unmistakable page (black EXTRA banner, red stamp,
// the photo in grey).
//
// Buttons (DOM/focus order): next (data-act next, primary), upgrades, board, quit.
//
// G: `records` = { level: { rank, record }, campaign: { rank, record, total, cleared } }
// from data/leaderboard.js puts "NEW RECORD" in the headline and the local
// rank in the numbers. `online` = { client, stage, score, profile } adds the
// scoreboard card when the online feature is on: SUBMIT / SKIP / ALWAYS after
// a run (JOIN / NOT NOW / NEVER first if the player has not been asked).
import { esc, masthead, money, stamp, stars, wire } from '../gazette/paper.js';
import { icon } from '../gazette/icons.js';
import { frontPage } from '../gazette/headlines.js';

export function Summary({ result: r, level, levelIndex = 0, vehicle, chronicle = {}, campaignComplete, rank, newBest, records = null, online = null, issue = 1, onNext, onUpgrades, onLeaderboard, onQuit }) {
  const fp = frontPage({ result: r, level, vehicle, chronicle, campaignComplete });
  // A record is news only for a shift that was finished and delivered something:
  // a failed or empty shift can top an empty board, but the paper does not cheer it.
  const earned = !!r.success && (r.delivered | 0) > 0;
  const record = earned && !!records?.level?.record;
  const campRecord = earned && !!records?.campaign?.record && (records.campaign.cleared | 0) > 1;
  if (record || campRecord) {
    fp.kicker = record ? `New record · ${fp.kicker}` : `Campaign record · ${fp.kicker}`;
    fp.headline = `NEW RECORD! ${fp.headline}`;
  }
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
          ${ranked ? `<p class="gz-ranked${record ? ' record' : ''}">${icon('trophy')}<span>${record ? 'New record' : r.success ? 'Made the board' : 'Still made the board'}: <b>No. ${rank + 1}</b> on this street</span></p>` : ''}
          ${records?.campaign && records.campaign.rank >= 0 ? `<p class="gz-ranked${campRecord ? ' record' : ''}">${icon('map')}<span>Campaign run: <b>${Math.round(records.campaign.total).toLocaleString('en-US')}</b> over ${records.campaign.cleared} ${records.campaign.cleared === 1 ? 'street' : 'streets'}, No. ${records.campaign.rank + 1}</span></p>` : ''}
          ${newBest && !ranked ? `<p class="gz-ranked">${icon('star')}<span>Your best on this street.</span></p>` : ''}
        </div>
        <div class="gz-front-story"><p><span class="gz-dropcap">${esc(fp.story.charAt(0))}</span>${esc(fp.story.slice(1))}</p></div>
      </div>
      <nav class="gz-front-actions" aria-label="What next">
        <div class="gz-online-slot" data-online></div>
        <button type="button" class="gz-btn primary" data-act="next"><span class="gz-btn-kicker">${esc(nextAside)}</span><span class="gz-btn-label">${esc(nextLabel)}</span>${icon('next', 'gz-btn-ico')}</button>
        <button type="button" class="gz-chip" data-act="upgrades">${icon('wrench')}<span>Upgrades</span></button>
        <button type="button" class="gz-chip" data-act="board">${icon('trophy')}<span>Leaderboard</span></button>
        <button type="button" class="gz-chip" data-act="quit">${icon('back')}<span>Main Menu</span></button>
      </nav>
    </article>`;
  wire(el.querySelector('.gz-front-actions'), { next: onNext, upgrades: onUpgrades, board: onLeaderboard, quit: onQuit });
  if (online?.client?.enabled) onlineCard(el.querySelector('[data-online]'), online);
  return el;
}

// The scoreboard card on the front page (only with the online feature on).
function onlineCard(box, { client, stage, score, profile, memo = {} }) {
  // memo survives the page being shown again (back from the leaderboard): one submit per shift
  const m = memo;
  let joining = false;
  const send = () => {
    m.sent = 'sending';
    m.p = client.submit(stage, score).then((res) => (m.sent = res));
    draw();
    m.p.then(() => box.isConnected && draw());
  };
  if (m.sent == null && client.registered && client.upload === 'always' && score > 0) m.sent = 'auto';
  function draw() {
    const a = document.activeElement;
    const had = a && box.contains(a) ? a.dataset.act : null;
    let html = '';
    if (!(score > 0)) html = '';
    else if (m.sent === 'auto' || m.sent === 'sending') html = `<p>${icon('globe')}<span>Sending to the online scoreboard…</span></p>`;
    else if (m.sent && typeof m.sent === 'object') {
      const st = m.sent.status;
      const where = m.sent.rank ? ` No. ${m.sent.rank} of ${m.sent.of} online.` : '';
      html = `<p>${icon('globe')}<span>${
        st === 'accepted' ? `Score sent.${where}` : st === 'review' ? 'Score sent; the scoreboard will check it.' : m.sent.queued ? 'Offline: the score is saved and will be sent later.' : 'The scoreboard did not take this score.'
      }</span></p>`;
    } else if (m.sent === 'skipped') html = `<p>${icon('globe')}<span>Not sent.</span></p>`;
    else if (client.registered && client.upload === 'ask')
      html = `<p>${icon('globe')}<span><b>Send this score to the online scoreboard?</b></span></p>
        <div class="gz-online-row consent">
          <button type="button" class="gz-chip primary-chip" data-act="submit">${icon('check')}<span>Submit</span></button>
          <button type="button" class="gz-chip" data-act="skip">${icon('x')}<span>Skip</span></button>
          <button type="button" class="gz-chip" data-act="always">${icon('next')}<span>Always</span></button>
        </div>`;
    else if (!client.registered && (joining || client.pending)) html = `<p>${icon('globe')}<span>Joining the online scoreboard…</span></p>`;
    else if (!client.registered && client.shouldOffer())
      html = `<p>${icon('globe')}<span><b>Join the online scoreboard?</b> Your name and courier ID go to the score server.</span></p>
        <div class="gz-online-row consent">
          <button type="button" class="gz-chip primary-chip" data-act="join">${icon('check')}<span>Join</span></button>
          <button type="button" class="gz-chip" data-act="later">${icon('clock')}<span>Not now</span></button>
          <button type="button" class="gz-chip quiet" data-act="never">${icon('x')}<span>Never</span></button>
        </div>`;
    box.innerHTML = html ? `<div class="gz-online-card">${html}</div>` : '';
    for (const b of box.querySelectorAll('[data-act]'))
      b.addEventListener('click', () => {
        const act = b.dataset.act;
        if (act === 'submit') send();
        else if (act === 'skip') (m.sent = 'skipped'), draw();
        else if (act === 'always') client.setUpload('always'), send();
        else if (act === 'later') client.later(), draw();
        else if (act === 'never') client.decline(), draw();
        else if (act === 'join') {
          joining = true;
          draw();
          client.register(profile.id, profile.name).then(() => {
            joining = false;
            draw();
          });
        }
      });
    if (had) (box.querySelector('[data-act]') || box.closest('.gz-front')?.querySelector('[data-act="next"]'))?.focus({ preventScroll: true });
  }
  draw();
  if (m.sent === 'auto') send();
  else if (m.sent === 'sending' && m.p) m.p.then(() => box.isConnected && draw()); // still in flight from the first showing
}
