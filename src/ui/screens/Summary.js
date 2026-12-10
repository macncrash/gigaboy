// Shift Summary / end-of-level tally screen.
export function Summary({ result, levelName, campaignComplete, rank, onNext, onUpgrades, onLeaderboard, onQuit }) {
  const el = document.createElement('div');
  el.className = 'screen';

  // Arcade flourish when the run cracks the top 10 (a failed run that still
  // scored is "on the board", not a celebration).
  const ranked = rank != null && rank >= 0 && result.score > 0;
  const rankBanner = !ranked
    ? ''
    : result.success
      ? `<div class="rating" style="color:var(--neon-cyan)">🏆 New High Score — #${rank + 1} on the leaderboard!</div>`
      : `<div class="rating summary-muted">Still made the board — #${rank + 1}</div>`;

  const title = campaignComplete
    ? 'You Beat the Route!'
    : result.success
      ? 'Shift Complete!'
      : 'Deactivated';

  // Why the shift ended (a failed shift reports its endReason).
  const failText = {
    time: `Out of time — ${result.delivered}/${result.target ?? '?'} delivered. Better luck next shift.`,
    stars: 'Rating hit zero. Better luck next shift.',
    fatal: `${result.endLabel ? `${result.endLabel}.` : 'Wrecked.'} Better luck next shift.`,
  };
  const failQuip = failText[result.endReason] || 'Better luck next shift.';
  // The running joke: after fees, you can clear less than zero.
  const negative = result.net < 0;
  const quip = negative
    ? `You owe the apps $${Math.abs(result.net).toFixed(2)}. Gig economy, baby. 💸${result.success ? '' : `<br/>${failQuip}`}`
    : result.success
      ? ''
      : failQuip;

  const nextLabel = campaignComplete
    ? 'Play Again'
    : result.success
      ? `Next Shift → ${levelName}`
      : 'Retry Shift';

  el.innerHTML = `
    <h1 class="logo summary-title${result.success ? '' : ' fail'}">${title}</h1>
    <div class="tally">
      <div class="tally-row"><span>Base Pay</span><span>$${result.basePay.toFixed(2)}</span></div>
      <div class="tally-row"><span>Tips (${result.perfect} perfect)</span><span>$${result.tips.toFixed(2)}</span></div>
      <div class="tally-row penalty"><span>Penalties (${result.missed ?? 0} missed)</span><span>-$${result.penalties.toFixed(2)}</span></div>
      <hr/>
      <div class="tally-row total"><span>Net Earnings</span><span style="color:${negative ? 'var(--danger)' : 'var(--gold)'}">$${result.net.toFixed(2)}</span></div>
    </div>
    ${rankBanner}
    ${quip ? `<div class="rating" style="max-width:420px">${quip}</div>` : ''}
    <div class="rating">★ Final Rating: ${result.stars.toFixed(1)} · Score ${Math.round(result.score)}${result.bestCombo >= 2 ? ` · 🔥 Best Combo ${result.bestCombo}x` : ''}</div>
    <div style="display:flex; gap:1rem; flex-wrap:wrap; justify-content:center;">
      <button data-act="next">${nextLabel}</button>
      <button class="secondary" data-act="upgrades">Upgrades</button>
      <button class="secondary" data-act="board">Leaderboard</button>
      <button class="secondary" data-act="quit">Main Menu</button>
    </div>
  `;
  el.querySelector('[data-act="next"]').onclick = onNext;
  el.querySelector('[data-act="upgrades"]').onclick = onUpgrades;
  el.querySelector('[data-act="board"]').onclick = onLeaderboard;
  el.querySelector('[data-act="quit"]').onclick = onQuit;
  return el;
}
