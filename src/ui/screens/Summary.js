// Shift Summary / end-of-level tally screen.
export function Summary({ result, levelName, campaignComplete, onNext, onUpgrades, onQuit }) {
  const el = document.createElement('div');
  el.className = 'screen';

  const title = campaignComplete
    ? 'You Beat the Route!'
    : result.success
      ? 'Shift Complete!'
      : 'Deactivated!';

  // The running joke: after fees, you can clear less than zero.
  const negative = result.net < 0;
  const quip = negative
    ? `You owe the apps $${Math.abs(result.net).toFixed(2)}. Gig economy, baby. 💸`
    : result.success
      ? ''
      : 'Rating hit zero. Better luck next shift.';

  const nextLabel = campaignComplete
    ? 'Play Again'
    : result.success
      ? `Next Shift → ${levelName}`
      : 'Retry Shift';

  el.innerHTML = `
    <h1 class="logo" style="font-size:2.6rem">${title}</h1>
    <div class="tally">
      <div class="tally-row"><span>Base Pay</span><span>$${result.basePay.toFixed(2)}</span></div>
      <div class="tally-row"><span>Tips (${result.perfect} perfect)</span><span>$${result.tips.toFixed(2)}</span></div>
      <div class="tally-row penalty"><span>Penalties (${result.missed ?? 0} missed)</span><span>-$${result.penalties.toFixed(2)}</span></div>
      <hr/>
      <div class="tally-row total"><span>Net Earnings</span><span style="color:${negative ? 'var(--danger)' : 'var(--gold)'}">$${result.net.toFixed(2)}</span></div>
    </div>
    ${quip ? `<div class="rating" style="max-width:420px">${quip}</div>` : ''}
    <div class="rating">★ Final Rating: ${result.stars.toFixed(1)}</div>
    <div style="display:flex; gap:1rem; flex-wrap:wrap; justify-content:center;">
      <button data-act="next">${nextLabel}</button>
      <button class="secondary" data-act="upgrades">Upgrades</button>
      <button class="secondary" data-act="quit">Main Menu</button>
    </div>
  `;
  el.querySelector('[data-act="next"]').onclick = onNext;
  el.querySelector('[data-act="upgrades"]').onclick = onUpgrades;
  el.querySelector('[data-act="quit"]').onclick = onQuit;
  return el;
}
