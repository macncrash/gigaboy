// Main Menu screen (per docs/gemini-code main-menu spec).
export function MainMenu({ profile, onStart }) {
  const el = document.createElement('div');
  el.className = 'screen';
  el.innerHTML = `
    <div class="tagline">A Delivery Dash</div>
    <h1 class="logo">GIG-BOY</h1>
    <div class="rating">★ Current Rating: ${profile.starRating.toFixed(1)}</div>
    <button data-act="start">Start Shift</button>
    <button class="secondary" data-act="upgrades">Upgrades</button>
    <button class="secondary" data-act="leaderboard">Leaderboard</button>
  `;
  el.querySelector('[data-act="start"]').onclick = onStart;
  el.querySelector('[data-act="upgrades"]').onclick = () =>
    alert('Shop / upgrades — coming soon.');
  el.querySelector('[data-act="leaderboard"]').onclick = () =>
    alert('Leaderboard — coming soon.');
  return el;
}
