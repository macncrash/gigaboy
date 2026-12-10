// The Garage: pick a courier and ride, then clock in. Each ride card has a
// window ([data-view]) where game/Attract draws that courier on their bike,
// live and turning (onViews(list) hands the windows over). The cards are
// buttons with aria-pressed; "Start Delivering" (data-act confirm) clocks in.
import { VEHICLES } from '../../data/vehicles.js';
import { chip, esc, page, sectionHead, stamp, streetName, wire } from '../gazette/paper.js';
import { icon, moodIcon } from '../gazette/icons.js';
import { clean } from '../gazette/headlines.js';

const clock = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
const pips = (v, max = 5) => {
  let h = '';
  for (let i = 0; i < max; i++) h += `<i class="${i < v ? 'on' : ''}"></i>`;
  return `<span class="gz-pips" aria-label="${v} of ${max}">${h}</span>`;
};
const MOOD = { golden_morning: 'Golden morning', noon: 'High noon', sunset: 'Sunset', overcast_rain: 'Overcast, rain', night: 'Night', bizarro_dusk: 'Bizarro dusk' };
const HAZ = {
  roomba: 'roombas', servebot: 'serve bots', pothole: 'potholes', bump: 'speed bumps', prius: 'silent Priuses', sedan: 'swerving cars',
  amazon: 'parcel vans', minivan: 'minivans', drone: 'drones', cybertruck: 'cyber-pickups', karen: 'Karens', ring: 'ring cams',
};

export function Loadout({ profile, shift, levelIndex = 0, bagBonus = 0, onConfirm, onBack, onSelect, onViews }) {
  let selected = profile.selectedVehicle;
  const cards = VEHICLES.map(
    (v) => `
    <button type="button" class="gz-ride${v.id === selected ? ' selected' : ''}" data-act="ride" data-id="${v.id}" aria-pressed="${v.id === selected}" style="--ride:#${v.color.toString(16).padStart(6, '0')}">
      <canvas class="gz-ride-view" data-view="${v.id}" width="2" height="2" aria-hidden="true"></canvas>
      <span class="gz-ride-name">${esc(v.driver)}</span>
      <span class="gz-ride-veh">${esc(v.vehicle)}</span>
      <span class="gz-ride-stats">
        <span><em>Speed</em>${pips(v.speed)}</span>
        <span><em>Bag</em>${pips(Math.min(5, Math.round(v.ammo / 1.6)))}<b>${v.ammo + bagBonus}</b></span>
        <span><em>Arm</em>${pips(v.power)}</span>
      </span>
      <span class="gz-ride-blurb">${esc(v.blurb)}</span>
      ${stamp('On shift', { tone: 'green', tilt: -9, cls: 'gz-ride-stamp' })}
    </button>`
  ).join('');
  const hazards = (shift.hazards || []).map((h) => HAZ[h]).filter(Boolean);
  const head = sectionHead({
    section: 'Section B2 · Garage',
    title: 'Pick Your Ride',
    glyph: 'wrench',
    deck: `Assignment: <b>${esc(streetName(shift.name))}</b> — ${shift.target} ${esc(clean(shift.item))} in ${clock(shift.timeLimit)}.`,
  });
  const body = `
    <div class="gz-garage" role="group" aria-label="Couriers">${cards}</div>
    <section class="gz-assign">
      <h3 class="gz-rule-title">The assignment</h3>
      <dl class="gz-facts">
        <div><dt>Street</dt><dd>${levelIndex + 1}. ${esc(streetName(shift.name))}</dd></div>
        <div><dt>Weather</dt><dd>${icon(moodIcon(shift.preset))}${esc(MOOD[shift.preset] || '')}</dd></div>
        <div><dt>Deliver</dt><dd>${shift.target} ${esc(clean(shift.item))}</dd></div>
        <div><dt>Clock</dt><dd>${clock(shift.timeLimit)}</dd></div>
        <div><dt>Porches</dt><dd>${shift.deliverSide == null ? 'Both sides of the street' : 'One side of the street'}</dd></div>
        ${shift.invertSteer ? '<div class="warn"><dt>Warning</dt><dd>Controls are mirrored</dd></div>' : ''}
        ${hazards.length ? `<div class="wide"><dt>Watch for</dt><dd>${esc(hazards.join(', '))}${shift.trains ? ', trains' : ''}</dd></div>` : ''}
      </dl>
      <div class="gz-actions">
        <button type="button" class="gz-btn primary gz-go" data-act="confirm">
          <span class="gz-btn-kicker">Clock in</span><span class="gz-btn-label">Start Delivering</span>${icon('play', 'gz-btn-ico')}
        </button>
        ${chip({ act: 'back', label: 'Back', glyph: 'back' })}
      </div>
    </section>`;
  const el = page({ id: 'loadout', head, body, wide: true });
  const select = (id) => {
    selected = id;
    for (const c of el.querySelectorAll('.gz-ride')) {
      const on = c.dataset.id === id;
      c.classList.toggle('selected', on);
      c.setAttribute('aria-pressed', String(on));
    }
    onSelect?.(id);
  };
  wire(el, {
    ride: (e, b) => select(b.dataset.id),
    confirm: () => onConfirm(selected),
    back: onBack,
  });
  // Hand the live-3D windows over once the page is in the document.
  el.mountViews = () => onViews?.([...el.querySelectorAll('[data-view]')].map((v) => ({ el: v, vehicleId: v.dataset.view })));
  return el;
}
