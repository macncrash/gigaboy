// Sports page: the standings. Local high scores from this device (top 10 per
// street and for the campaign; data/leaderboard.js), the courier's byline,
// and, when the online scoreboard is switched on, the online standings and
// the scoreboard sign-up (JOIN / NOT NOW / NEVER, SUBMIT preference, delete).
//
// The table renders rows from ANY source: el.setRows(rows, { title, note })
//   rows = [{ rank, name, score, you, stars?, vehicle?, date?, cleared?, level?, delivered? }]
//
//   Leaderboard({ profile, levels, board, online, onEditName, onBack, onClear })
//     board    'campaign' | level index (0-based): the table shown first
//     online   the ScoreClient, or null when the feature is off
import { campaignBoard, clearScores, levelBoard } from '../../data/leaderboard.js';
import { shortId } from '../../data/profile.js';
import { getVehicle } from '../../data/vehicles.js';
import { chip, esc, page, sectionHead, streetName, wire } from '../gazette/paper.js';
import { icon } from '../gazette/icons.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (t) => {
  if (!t) return '';
  const d = new Date(t);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
};
const rideName = (id) => (id ? String(getVehicle(id)?.vehicle || id).replace(/^Standard\s+/i, '').replace(/^Thermal-Bag\s+/i, '') : '');

/** Local rows for a board, marking the player's own by ID (or by name on rows from before IDs). */
export function localRows(profile, board = 0) {
  const list = board === 'campaign' ? campaignBoard() : levelBoard(board);
  return list.map((e, i) => ({
    rank: i + 1,
    name: e.name,
    score: e.score,
    you: e.id ? e.id === profile.id : e.name === profile.name,
    stars: e.stars,
    vehicle: rideName(e.vehicle),
    date: e.date,
    cleared: board === 'campaign' ? e.cleared : null,
    delivered: e.delivered,
  }));
}

const starCell = (n) => (n > 0 ? `${icon('star', 'gz-tstar')}${(+n).toFixed(1)}` : '');

function table(rows, { note = '', campaign = false, online = false } = {}) {
  if (!rows.length)
    return `<div class="gz-empty">${icon('trophy')}<p><b>No results filed yet.</b> ${esc(note || (campaign ? 'Clear a street from Level 1 on and your run makes the paper.' : 'Finish a shift here and your score makes the paper.'))}</p></div>`;
  const body = rows
    .map(
      (r) => `<tr class="${r.you ? 'you' : ''}${r.rank <= 3 ? ` top top${r.rank}` : ''}">
        <td class="rk">${r.rank}</td>
        <td class="nm">${esc(r.name)}${r.you ? '<span class="gz-you">you</span>' : ''}${online && r.shortId ? `<small class="gz-sid">${esc(r.shortId)}</small>` : ''}</td>
        <td class="sc">${Math.round(+r.score || 0).toLocaleString('en-US')}</td>
        ${online ? '' : `<td class="st">${campaign ? `${r.cleared ?? 0}/6 · ` : ''}${starCell(r.stars)}</td>
        <td class="rd">${esc(r.vehicle || '')}</td>
        <td class="dt">${esc(day(r.date))}</td>`}
      </tr>`
    )
    .join('');
  return `<table class="gz-table${online ? ' online' : ''}">
      <caption class="gz-sr">Leaderboard</caption>
      <thead><tr><th class="rk">No.</th><th>Courier</th><th class="sc">Score</th>${online ? '' : `<th class="st">${campaign ? 'Streets · rating' : 'Rating'}</th><th class="rd">Ride</th><th class="dt">Date</th>`}</tr></thead>
      <tbody>${body}</tbody>
    </table>`;
}

const seg = (act, value, options) =>
  `<div class="gz-seg gz-board-tabs" role="group">${options
    .map(([v, label, aria]) => `<button type="button" class="gz-seg-btn" data-act="${act}" data-value="${v}" aria-pressed="${String(v) === String(value)}"${aria ? ` aria-label="${esc(aria)}"` : ''}>${esc(label)}</button>`)
    .join('')}</div>`;

export function Leaderboard({ profile, levels = [], board = 0, online = null, onEditName, onBack, onClear }) {
  let which = board;
  let source = 'local';
  let armedClear = false;
  let armedDelete = false;
  const head = sectionHead({
    section: 'Section C1 · Sports',
    title: 'Leaderboard',
    glyph: 'trophy',
    deck: 'The top ten on each street, and the best campaign runs, on this device. Scores count deliveries, tips and style.',
  });
  const body = `
    <div class="gz-board-nav" data-nav></div>
    <h3 class="gz-rule-title" data-board-title></h3>
    <div class="gz-board" data-board></div>
    <div class="gz-online" data-online></div>
    <div class="gz-byline">
      <span class="gz-byline-who">${icon('user')}<span>Your byline <b data-byline>${esc(profile.name)}</b><small>Courier ID ${esc(shortId(profile.id))}</small></span></span>
      ${chip({ act: 'name', label: 'Change name', glyph: 'wrench' })}
    </div>
    <div class="gz-actions">
      ${chip({ act: 'back', label: 'Back', glyph: 'back', attrs: 'data-pad-back' })}
      ${chip({ act: 'clear', label: 'Clear local scores', glyph: 'x', cls: 'quiet' })}
    </div>`;
  const el = page({ id: 'leaderboard', head, body, wide: true });
  el.dataset.padLinear = '';
  const $ = (k) => el.querySelector(`[data-${k}]`);

  const title = () => (which === 'campaign' ? 'Campaign: best runs' : `Level ${+which + 1} · ${streetName(levels[which]?.name || '')}`);

  function nav() {
    const tabs = [['campaign', 'Campaign']];
    levels.forEach((l, i) => tabs.push([i, `L${i + 1}`, `Level ${i + 1}, ${streetName(l.name)}`]));
    $('nav').innerHTML = seg('board', which, tabs) + (online?.enabled ? seg('source', source, [['local', 'This device'], ['online', 'Online']]) : '');
    wire($('nav'), {
      board: (e, b) => {
        which = b.dataset.value === 'campaign' ? 'campaign' : +b.dataset.value;
        refresh(true);
      },
      source: (e, b) => {
        source = b.dataset.value;
        refresh(true);
      },
    });
  }

  let fetchSeq = 0;
  function showBoard() {
    $('board-title').textContent = `${title()}${source === 'online' ? ' · online' : ''}`;
    if (source === 'online' && online?.enabled) {
      if (which === 'campaign') {
        $('board').innerHTML = table([], { note: 'Online standings are kept per street. Pick a level.' });
        return;
      }
      $('board').innerHTML = `<div class="gz-empty">${icon('globe')}<p><b>Fetching the online standings…</b></p></div>`;
      const seq = ++fetchSeq;
      online.fetchBoard(+which + 1).then((b) => {
        if (seq !== fetchSeq || !el.isConnected) return;
        if (!b) {
          $('board').innerHTML = table([], { note: online.status.error === 'OFFLINE' ? 'The scoreboard cannot be reached right now.' : 'The scoreboard did not answer.' });
          return;
        }
        const rows = b.top.slice(0, 10);
        if (b.you && !rows.some((r) => r.you)) rows.push(b.you);
        $('board').innerHTML = table(rows, { online: true, note: 'Nobody has sent a score for this street yet.' });
      });
      return;
    }
    $('board').innerHTML = table(localRows(profile, which), { campaign: which === 'campaign' });
  }

  function onlinePanel() {
    const box = $('online');
    if (!online || !online.enabled) {
      box.innerHTML = `<p class="gz-online-off">${icon('globe')}<span>Online scores are not set up yet: these are the scores on this device.</span></p>`;
      return;
    }
    const st = online.status;
    const err = st.error ? `<small class="gz-online-err">${esc(st.error.toLowerCase())}</small>` : '';
    const queued = online.queue.length ? `<small>${online.queue.length} score${online.queue.length > 1 ? 's' : ''} waiting to be sent</small>` : '';
    if (online.registered) {
      box.innerHTML = `<div class="gz-online-card on">
          <p>${icon('globe')}<span><b>On the online scoreboard</b> as ${esc(profile.name)} (ID ${esc(shortId(online.id))}). ${queued}${err}</span></p>
          <div class="gz-online-row"><span class="gz-online-label">After a shift</span>${seg('upload', online.upload, [['ask', 'Ask'], ['always', 'Always send'], ['never', 'Never']])}</div>
          <div class="gz-online-row">${chip({ act: 'forget', label: armedDelete ? 'Press again: delete it' : 'Delete my online profile', glyph: 'x', cls: armedDelete ? 'quiet armed' : 'quiet' })}</div>
        </div>`;
    } else if (online.pending) {
      box.innerHTML = `<div class="gz-online-card"><p>${icon('globe')}<span><b>Joining the online scoreboard…</b> It will finish when the server can be reached. ${err}</span></p></div>`;
    } else if (online.shouldOffer()) {
      box.innerHTML = `<div class="gz-online-card offer">
          <p>${icon('globe')}<span><b>Join the online scoreboard?</b> Your name and courier ID are sent to the score server; nothing else about you is.</span></p>
          <div class="gz-online-row consent">
            ${chip({ act: 'join', label: 'Join', glyph: 'check', cls: 'primary-chip' })}
            ${chip({ act: 'later', label: 'Not now', glyph: 'clock' })}
            ${chip({ act: 'never', label: 'Never', glyph: 'x', cls: 'quiet' })}
          </div>
        </div>`;
    } else {
      box.innerHTML = `<div class="gz-online-card"><p>${icon('globe')}<span>Not on the online scoreboard. ${err}</span></p>
        <div class="gz-online-row">${chip({ act: 'join', label: 'Join the online scoreboard', glyph: 'check' })}</div></div>`;
    }
    wire(box, {
      join: () => online.register(profile.id, profile.name).then(() => refresh()),
      later: () => (online.later(), refresh()),
      never: () => (online.decline(), refresh()),
      upload: (e, b) => (online.setUpload(b.dataset.value), refresh()),
      forget: () => {
        if (!armedDelete) {
          armedDelete = true;
          return refresh();
        }
        armedDelete = false;
        online.forget().then(() => {
          if (source === 'online') source = 'local';
          refresh(true);
        });
      },
    });
  }

  function refresh(boardToo = false) {
    const a = document.activeElement;
    const keep = a && el.contains(a) && a.dataset.act ? `[data-act="${a.dataset.act}"]${a.dataset.value ? `[data-value="${a.dataset.value}"]` : ''}` : null;
    nav();
    if (boardToo || source === 'local') showBoard();
    onlinePanel();
    if (keep) (el.querySelector(keep) || el.querySelector('[data-act="back"]'))?.focus({ preventScroll: true });
  }

  wire(el.querySelector('.gz-byline'), { name: () => onEditName?.() });
  wire(el.querySelector('.gz-actions'), {
    back: () => onBack(),
    clear: (e, b) => {
      if (!armedClear) {
        armedClear = true;
        b.querySelector('span').textContent = 'Press again to clear';
        b.classList.add('armed');
        return;
      }
      (onClear || clearScores)();
      b.querySelector('span').textContent = 'Local scores cleared';
      b.disabled = true;
      showBoard();
    },
  });
  /** Replace the table (any source). */
  el.setRows = (r, opts = {}) => {
    $('board').innerHTML = table(r || [], { note: opts.note, online: !!opts.online });
    if (opts.title) $('board-title').textContent = opts.title;
  };
  const off = online?.onChange?.(() => el.isConnected && !online.status.busy && refresh());
  el.unmount = () => off?.();
  refresh(true);
  return el;
}
