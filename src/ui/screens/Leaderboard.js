// Sports page: the standings table + the player's byline.
//
// The table renders rows from ANY source: pass `rows` as
//   [{ rank, name, score, you, level?, delivered? }]
// (an online scoreboard can hand its rows straight in, or call
// el.setRows(rows, { title, note }) later, e.g. after a fetch). Without
// `rows` it shows the local board (data/leaderboard.js).
import { loadLeaderboard, clearLeaderboard } from '../../data/leaderboard.js';
import { chip, esc, page, sectionHead, wire } from '../gazette/paper.js';
import { icon } from '../gazette/icons.js';

const shortLevel = (l) => String(l || '').replace(/^Level\s*(\d+)\s*[—-]\s*/, '$1. ');

/** Local board -> rows. */
export function localRows(name) {
  return loadLeaderboard().map((e, i) => ({
    rank: i + 1,
    name: e.name,
    score: e.score,
    you: e.name === name,
    level: e.level,
    delivered: e.delivered,
  }));
}

function table(rows, note) {
  if (!rows.length)
    return `<div class="gz-empty">${icon('trophy')}<p><b>No results filed yet.</b> ${esc(note || 'Finish a shift and your score makes the paper.')}</p></div>`;
  const body = rows
    .map(
      (r) => `<tr class="${r.you ? 'you' : ''}${r.rank <= 3 ? ` top top${r.rank}` : ''}">
        <td class="rk">${r.rank}</td>
        <td class="nm">${esc(r.name)}${r.you ? '<span class="gz-you">you</span>' : ''}</td>
        <td class="lv">${esc(shortLevel(r.level))}</td>
        <td class="dl">${r.delivered ?? ''}</td>
        <td class="sc">${Math.round(+r.score || 0).toLocaleString('en-US')}</td>
      </tr>`
    )
    .join('');
  return `<table class="gz-table">
      <caption class="gz-sr">Leaderboard</caption>
      <thead><tr><th class="rk">No.</th><th>Courier</th><th class="lv">Street</th><th class="dl">Orders</th><th class="sc">Score</th></tr></thead>
      <tbody>${body}</tbody>
    </table>`;
}

export function Leaderboard({ profile, rows = null, title = 'Standings', note = '', onSaveName, onBack, onClear }) {
  const head = sectionHead({ section: 'Section C1 · Sports', title: 'Leaderboard', glyph: 'trophy', deck: 'The top ten couriers on this device. Scores count deliveries, tips and style.' });
  const body = `
    <h3 class="gz-rule-title" data-board-title>${esc(title)}</h3>
    <div class="gz-board" data-board>${table(rows || localRows(profile.name), note)}</div>
    <div class="gz-byline interactive">
      <label for="gz-name">Your byline</label>
      <input id="gz-name" data-name maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(profile.name)}" />
    </div>
    <div class="gz-actions">
      ${chip({ act: 'back', label: 'Back', glyph: 'back' })}
      ${chip({ act: 'clear', label: 'Clear scores', glyph: 'x', cls: 'quiet' })}
    </div>`;
  const el = page({ id: 'leaderboard', head, body, wide: true });
  const input = el.querySelector('[data-name]');
  const save = () => {
    const v = input.value.trim().slice(0, 12) || 'YOU';
    input.value = v;
    onSaveName?.(v);
  };
  input.addEventListener('change', save);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      save();
      input.blur();
    }
  });
  // Two-step clear (no browser dialog): the first press arms, the second clears.
  let armed = false;
  wire(el, {
    back: () => {
      save();
      onBack();
    },
    clear: (e, b) => {
      if (!armed) {
        armed = true;
        b.querySelector('span').textContent = 'Press again to clear';
        b.classList.add('armed');
        return;
      }
      (onClear || clearLeaderboard)();
      el.setRows([]);
      b.querySelector('span').textContent = 'Scores cleared';
      b.disabled = true;
    },
  });
  /** Replace the table (any source). */
  el.setRows = (r, opts = {}) => {
    el.querySelector('[data-board]').innerHTML = table(r || [], opts.note);
    if (opts.title) el.querySelector('[data-board-title]').textContent = opts.title;
  };
  return el;
}
