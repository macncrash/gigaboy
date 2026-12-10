// Bus -> HUD (toasts, porch pops, intro, indicator). Gameplay never calls the HUD directly.
//   hud      the Hud instance
//   project  (Vector3) -> {x, y} | null   world -> screen px
//   aim      () -> {x, y}                 screen pos of the aim marker
// Every handler tolerates missing optional payload fields (wave-1 emitters
// add richer payloads over time; see core/events.js).
//
// Wording: a hazard is called the same thing in its warning and in its hit
// ("SWERVING CAR AHEAD ▶" → "SWERVING CAR −$22"), and the hit replaces its
// own warning instead of stacking under it. Repeats refresh a toast; they
// never grow a "×4" counter.
import { EV } from '../core/events.js';

const HAZARD_NAME = {
  prius: 'PRIUS', sedan: 'SWERVING CAR', slowcar: 'SLOW CAR', amazon: 'PARCEL VAN', minivan: 'MINIVAN',
  cybertruck: 'CYBERTRUCK', train: 'TRAIN', roomba: 'ROOMBA', servebot: 'SERVE BOT', drone: 'DRONE', karen: 'KAREN',
  package: 'PACKAGE', ring: 'RING CAM', pothole: 'POTHOLE', bump: 'SPEED BUMP',
};
const MISS_TEXT = { short: 'TOO SHORT', long: 'TOO LONG', wide: 'WIDE' };
const RIDER_HEAD = 1.9; // m: word pops sit just above the rider's head

export function bindUi(bus, { hud, project, aim }) {
  hud.project = project;
  let rider = null; // live, read-only (session:begin)
  const fallback = () => aim?.() || { x: innerWidth / 2, y: innerHeight * 0.3 };
  const pos = (at) => (at ? project(at) : null) || fallback();
  const atRider = () => {
    const p = rider?.position;
    if (!p) return fallback();
    const v = p.clone();
    v.y += RIDER_HEAD;
    return project(v) || fallback();
  };
  const money = (v) => `$${(+v || 0).toFixed(2)}`;
  const on = (type, fn) => bus.on(type, (e) => fn(e || {}));
  const name = (kind, def) => HAZARD_NAME[kind] || (def?.label || 'HAZARD').replace(/!+$/, '');

  const offs = [
    on(EV.SESSION_BEGIN, (e) => (rider = e.rider || null)),
    on(EV.SHIFT_START, (e) => hud.intro(e.level)),
    on(EV.THROW, () => hud.hideIntro(true)), // first throw: the player has it
    on(EV.THROW_AIM, (e) => hud.aim?.(e)),

    // One pop per delivery, just below the porch deck (clear of its pin,
    // which turns into the check and rises); mailbox / bullseye / cash-x2 are
    // folded into it.
    on(EV.DELIVERY, (e) => {
      if (e.result === 'window') return hud.toast(`WINDOW SMASHED  −$${e.cost ?? ''}`, 'bad', { icon: '💥', key: 'window' });
      if (e.result !== 'perfect' && e.result !== 'bonus') return;
      const p = pos(e.at);
      const tag = e.result === 'bonus' ? '📬 ' : e.bullseye ? '🎯 ' : '';
      const mult = e.cashMult > 1 ? ` ×${e.cashMult}` : '';
      hud.pop(`${tag}+${money(e.total)}${mult}`, 'good', p.x, p.y + 26, e.result === 'bonus' || !!e.bullseye);
    }),
    on(EV.MISS, (e) => {
      const why = MISS_TEXT[e.reason ?? e.kind ?? e.type];
      const p = e.at ? project(e.at) : null;
      if (p) hud.pop(why ? `${why}!` : 'MISS', 'bad', p.x, p.y - 20);
    }),
    on(EV.ORDER_MISSED, (e) => {
      const cost = +e.cost || 0;
      hud.toast((n) => (n > 1 ? `${n} ORDERS MISSED  −$${n * cost}` : `ORDER MISSED  −$${cost}`), 'bad', { icon: '📦', key: 'missed' });
    }),

    on(EV.HAZARD_HIT, (e) => {
      const nm = name(e.kind, e.def);
      const key = `hz-${e.kind}`;
      if (e.outcome === 'smash') return hud.toast(`SMASHED ${nm}  +$3`, 'power', { icon: '⭐', key });
      if (e.outcome === 'bump') return hud.pop('BUMP!', 'info', ...xy(atRider()));
      if (e.outcome === 'blocked') return hud.toast(`SHIELD BLOCKED ${nm}`, 'power', { icon: '🛡️', key });
      if (e.outcome === 'fatal') return hud.toast(e.text || `${nm}`, 'bad', { icon: '☠️', key });
      hud.toast(`${nm}${e.cost ? `  −$${e.cost}` : ''}`, 'bad', { icon: '💢', key });
    }),
    on(EV.HAZARD_TELEGRAPH, (e) => {
      const side = e.side < 0 ? ' ◀' : e.side > 0 ? ' ▶' : '';
      hud.toast(`${name(e.kind)} AHEAD${side}`, 'warn', { icon: '⚠️', key: `hz-${e.kind}`, life: 1300 });
    }),
    on(EV.HAZARD_NEAR_MISS, (e) => {
      const r = e.reward ? `  +${money(e.reward)}` : '';
      const chain = e.streak > 1 ? ` · ${e.streak} in a row` : '';
      hud.toast(`CLOSE CALL${r}${chain}`, 'power', { icon: '💨', key: 'near' });
    }),

    on(EV.PICKUP, (e) => {
      if (e.kind === 'crate') return hud.toast('RESTOCKED', 'good', { icon: '🍔', key: 'crate' });
      const d = e.def || {};
      hud.toast(`${(d.name || e.id || 'POWER-UP').toUpperCase()}${d.blurb ? ` · ${d.blurb}` : ''}`, 'power', { icon: d.icon || '✨', key: `pu-${e.id || d.name}` });
    }),
    on(EV.POWERUP_END, (e) => hud.toast(`${e.def?.name || e.id || 'Power-up'} wore off`, 'info', { icon: e.def?.icon || '', key: `pu-${e.id || e.def?.name}` })),

    on(EV.COMBO, (e) => {
      if (e.combo >= 5 && e.combo % 5 === 0) hud.toast(`${e.combo} IN A ROW!`, 'good', { icon: '🔥', key: 'combo' });
    }),
    on(EV.COMBO_BREAK, (e) => hud.toast(`COMBO ×${e.combo ?? ''} LOST`, 'info', { key: 'combo' })),
    on(EV.STAR_GAIN, () => hud.toast('STREAK BONUS  +½ STAR', 'good', { icon: '⭐', key: 'combo' })),
    on(EV.TIMER_WARN, (e) => {
      if (e.left === 30 || e.left === 10) hud.toast(`${e.left} SECONDS LEFT`, 'warn', { icon: '⏱', key: 'timer' });
    }),
    on(EV.TRAIN_WARN, () => hud.toast('TRAIN COMING — BRAKE!', 'warn', { icon: '🚆', key: 'train', life: 2600 })),
    on(EV.TRAIN_GATES, (e) => e.down && hud.toast('GATES DOWN — STOP!', 'warn', { icon: '🚧', key: 'train', life: 2200 })),
  ];
  return () => {
    offs.forEach((off) => off());
    hud.project = null;
  };
}

const xy = (p) => (p ? [p.x, p.y] : [innerWidth / 2, innerHeight * 0.3]);
