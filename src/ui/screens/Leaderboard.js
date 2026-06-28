import { loadLeaderboard, clearLeaderboard } from '../../data/leaderboard.js';

const esc = (s) => String(s).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]);
const shortLevel = (l) => esc(l).replace('Level', 'Lv').replace(/ —.*/, '');

// High-score table + an editable handle. onSaveName(name) persists the handle.
export function Leaderboard({ profile, onSaveName, onBack }) {
  const el = document.createElement('div');
  el.className = 'screen';

  const list = loadLeaderboard();
  const rows = list.length
    ? list
        .map(
          (e, i) => `<tr class="${e.name === profile.name ? 'me' : ''}">
            <td>${i + 1}</td><td class="nm">${esc(e.name)}</td>
            <td class="sc">${e.score}</td><td class="lv">${shortLevel(e.level)}</td>
            <td class="dl">${e.delivered}</td></tr>`
        )
        .join('')
    : `<tr><td colspan="5" style="opacity:.6;padding:1rem">No scores yet — go deliver! 🛵</td></tr>`;

  el.innerHTML = `
    <h2>🏆 Leaderboard</h2>
    <table class="board">
      <thead><tr><th>#</th><th>Name</th><th>Score</th><th>Level</th><th>📦</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="name-row interactive">
      <label>Your handle:</label>
      <input data-name maxlength="12" value="${esc(profile.name)}" />
    </div>
    <div style="display:flex; gap:1rem; flex-wrap:wrap; justify-content:center;">
      <button data-act="back">Back</button>
      <button class="secondary" data-act="clear">Clear Scores</button>
    </div>
  `;

  const input = el.querySelector('[data-name]');
  input.onchange = () => {
    const v = input.value.trim().slice(0, 12) || 'YOU';
    input.value = v;
    onSaveName(v);
  };
  el.querySelector('[data-act="back"]').onclick = () => {
    onSaveName(input.value.trim().slice(0, 12) || 'YOU');
    onBack();
  };
  el.querySelector('[data-act="clear"]').onclick = () => {
    if (confirm('Clear all leaderboard scores?')) {
      clearLeaderboard();
      onBack();
    }
  };
  return el;
}
