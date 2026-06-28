import { UPGRADES, upgradeCost } from '../../data/upgrades.js';

// Upgrade Shop: spend Tips on permanent stat upgrades. Calls onBuy(id) after a
// successful purchase (which mutates + saves the profile) and re-renders.
export function Shop({ profile, onBuy, onBack }) {
  const el = document.createElement('div');
  el.className = 'screen';
  el.appendChild(render(profile, onBuy, onBack));
  return el;
}

function render(profile, onBuy, onBack) {
  const frag = document.createDocumentFragment();

  const head = document.createElement('h2');
  head.textContent = 'Upgrades';
  frag.appendChild(head);

  const bal = document.createElement('div');
  bal.className = 'rating';
  bal.textContent = `💵 Tips: $${profile.tips}`;
  frag.appendChild(bal);

  const row = document.createElement('div');
  row.className = 'card-row';

  for (const u of UPGRADES) {
    const level = profile.upgrades[u.id] || 0;
    const maxed = level >= u.max;
    const cost = upgradeCost(u, level);
    const afford = profile.tips >= cost;

    const card = document.createElement('div');
    card.className = 'vehicle-card';
    card.style.cursor = 'default';
    card.innerHTML = `
      <h3>${u.icon} ${u.name}</h3>
      <div class="sub">${u.desc}</div>
      <div class="stat"><span>Level</span><span>${'●'.repeat(level)}${'○'.repeat(u.max - level)}</span></div>
      <div class="stat"><span style="opacity:.7">${u.effect}</span></div>
    `;

    const btn = document.createElement('button');
    btn.style.marginTop = '0.6rem';
    btn.style.minWidth = '0';
    btn.style.width = '100%';
    if (maxed) {
      btn.textContent = 'MAXED';
      btn.disabled = true;
      btn.className = 'secondary';
    } else {
      btn.textContent = `Buy · $${cost}`;
      btn.disabled = !afford;
      if (!afford) {
        btn.className = 'secondary';
        btn.style.opacity = '0.5';
      }
      btn.onclick = () => onBuy(u.id);
    }
    card.appendChild(btn);
    row.appendChild(card);
  }
  frag.appendChild(row);

  const back = document.createElement('button');
  back.className = 'secondary';
  back.textContent = 'Back';
  back.onclick = onBack;
  frag.appendChild(back);

  return frag;
}

// Re-render in place after a purchase without losing the screen element.
Shop.refresh = function (el, profile, onBuy, onBack) {
  el.innerHTML = '';
  el.appendChild(render(profile, onBuy, onBack));
};
