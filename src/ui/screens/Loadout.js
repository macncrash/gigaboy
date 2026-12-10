import { VEHICLES } from '../../data/vehicles.js';

// Shift Loadout screen: pick a vehicle, see the shift objective, confirm.
export function Loadout({ profile, shift, onConfirm, onBack }) {
  const el = document.createElement('div');
  el.className = 'screen';

  let selected = profile.selectedVehicle;

  const cards = VEHICLES.map(
    (v) => `
    <div class="vehicle-card ${v.id === selected ? 'selected' : ''}" data-id="${v.id}">
      <h3>${v.driver}</h3>
      <div class="sub">${v.vehicle}</div>
      <div class="stat"><span>Speed</span><span class="bar" style="--val:${v.speed}"></span></div>
      <div class="stat"><span>Ammo</span><span class="bar" style="--val:${v.ammo}"></span></div>
      <div class="stat"><span>Power</span><span class="bar" style="--val:${v.power}"></span></div>
    </div>`
  ).join('');

  el.innerHTML = `
    <h2>Shift Loadout</h2>
    <div class="card-row loadout-row">${cards}</div>
    <div class="shift-details">
      <strong>${shift.neighborhood}</strong><br/>
      Objective: Deliver ${shift.target} ${shift.item} intact.
    </div>
    <div style="display:flex; gap:1rem; flex-wrap:wrap; justify-content:center;">
      <button data-act="confirm">Start Delivering</button>
      <button class="secondary" data-act="back">Back</button>
    </div>
  `;

  el.querySelectorAll('.vehicle-card').forEach((card) => {
    card.onclick = () => {
      selected = card.dataset.id;
      el.querySelectorAll('.vehicle-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
    };
  });
  el.querySelector('[data-act="confirm"]').onclick = () => onConfirm(selected);
  el.querySelector('[data-act="back"]').onclick = onBack;
  return el;
}
