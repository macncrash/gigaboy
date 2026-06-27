// Shift Summary / end-of-level tally screen.
export function Summary({ result, onNext, onQuit }) {
  const el = document.createElement('div');
  el.className = 'screen';
  const title = result.success ? 'Shift Complete!' : 'Deactivated!';

  el.innerHTML = `
    <h1 class="logo" style="font-size:2.6rem">${title}</h1>
    <div class="tally">
      <div class="tally-row"><span>Base Pay</span><span>$${result.basePay.toFixed(2)}</span></div>
      <div class="tally-row"><span>Tips (${result.perfect} perfect)</span><span>$${result.tips.toFixed(2)}</span></div>
      <div class="tally-row penalty"><span>Penalties</span><span>-$${result.penalties.toFixed(2)}</span></div>
      <hr/>
      <div class="tally-row total"><span>Net Earnings</span><span>$${result.net.toFixed(2)}</span></div>
    </div>
    <div class="rating">★ Final Rating: ${result.stars.toFixed(1)}</div>
    <div style="display:flex; gap:1rem; flex-wrap:wrap; justify-content:center;">
      <button data-act="next">Next Shift</button>
      <button class="secondary" data-act="quit">Main Menu</button>
    </div>
  `;
  el.querySelector('[data-act="next"]').onclick = onNext;
  el.querySelector('[data-act="quit"]').onclick = onQuit;
  return el;
}
