// Bus -> HUD (toasts, porch pops, intro, indicator). Gameplay never calls the HUD directly.
//   hud      the Hud instance
//   project  (Vector3) -> {x, y} | null   world -> screen px
//   aim      () -> {x, y}                 screen pos of the aim marker
// Every handler tolerates missing optional payload fields (wave-1 emitters
// add richer payloads over time; see core/events.js).
//
// Wording: a hazard is called the same thing in its warning and in its hit
// ("SWERVING CAR AHEAD · RIGHT" then "SWERVING CAR −$22"), and the hit replaces its
// own warning instead of stacking under it. Repeats refresh a toast; they
// never grow a "×4" counter.
import { EV } from '../core/events.js';
import { icon, POWERUP_ICON } from './gazette/icons.js';
import { clean } from './gazette/headlines.js';

const HAZARD_NAME = {
  prius: 'PRIUS', sedan: 'SWERVING CAR', slowcar: 'SLOW CAR', amazon: 'PARCEL VAN', minivan: 'MINIVAN',
  cybertruck: 'CYBERTRUCK', train: 'TRAIN', roomba: 'ROOMBA', servebot: 'SERVE BOT', drone: 'DRONE', karen: 'KAREN',
  package: 'PACKAGE', ring: 'RING CAM', pothole: 'POTHOLE', bump: 'SPEED BUMP',
  dog: 'LOOSE DOG', ball: 'BALL IN THE ROAD',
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
    on(EV.SESSION_BEGIN, (e) => {
      rider = e.rider || null;
      hud.rider = rider;
      hud.chaser?.(null);
    }),
    on(EV.SHIFT_START, (e) => hud.intro(e.level)),
    on(EV.THROW, () => hud.hideIntro(true)), // first throw: the player has it
    on(EV.THROW_AIM, (e) => hud.aim?.(e)),

    // One pop per delivery, just below the porch deck (clear of its pin,
    // which turns into the check and rises); mailbox / bullseye / cash-x2 are
    // folded into it.
    on(EV.DELIVERY, (e) => {
      if (e.result === 'window') return hud.toast(`WINDOW SMASHED  −$${e.cost ?? ''}`, 'bad', { icon: icon('window'), key: 'window' });
      if (e.result !== 'perfect' && e.result !== 'bonus') return;
      const p = pos(e.at);
      const tag = e.result === 'bonus' ? 'mailbox' : e.bullseye ? 'target' : '';
      const mult = e.cashMult > 1 ? ` ×${e.cashMult}` : '';
      hud.pop(`+${money(e.total)}${mult}`, 'good', p.x, p.y + 26, e.result === 'bonus' || !!e.bullseye, tag ? icon(tag) : '', e.lotId != null ? `lot-${e.lotId}` : null);
    }),
    on(EV.MISS, (e) => {
      const why = MISS_TEXT[e.reason ?? e.kind ?? e.type];
      const p = e.at ? project(e.at) : null;
      if (p) hud.pop(why ? `${why}!` : 'MISS', 'bad', p.x, p.y - 20);
    }),
    // Quieter than a missed order: no penalty, just a nudge toward a crate.
    on(EV.ORDER_OUT_OF_STOCK, () => {
      hud.toast((n) => (n > 1 ? `${n} ORDERS · OUT OF STOCK` : 'OUT OF STOCK · GRAB A CRATE'), 'info', { icon: icon('bag'), key: 'oos', rank: 1.2 });
    }),
    on(EV.ORDER_MISSED, (e) => {
      const cost = +e.cost || 0;
      hud.toast((n) => (n > 1 ? `${n} ORDERS MISSED  −$${n * cost}` : `ORDER MISSED  −$${cost}`), 'bad', { icon: icon('box'), key: 'missed' });
    }),

    on(EV.HAZARD_HIT, (e) => {
      const nm = name(e.kind, e.def);
      const key = `hz-${e.kind}`;
      if (e.outcome === 'smash') return hud.toast(`SMASHED ${nm}  +$3`, 'power', { icon: icon('star'), key });
      if (e.outcome === 'bump') return hud.pop('BUMP!', 'info', ...xy(atRider()));
      if (e.outcome === 'blocked') return hud.toast(`SHIELD BLOCKED ${nm}`, 'power', { icon: icon('shield'), key });
      if (e.outcome === 'fatal') return hud.toast(clean(e.text || `${nm}`), 'bad', { icon: icon('skull'), key });
      hud.toast(`${nm}${e.cost ? `  −$${e.cost}` : ''}`, 'bad', { icon: icon('burst'), key });
    }),
    // A warning stays up until its hazard has passed the rider (ref), the
    // most dangerous first (rank: 3 fatal .. 0 harmless). The dog's chase
    // keeps its chip while it chases and says what to do about it.
    on(EV.HAZARD_TELEGRAPH, (e) => {
      const rank = 1 + (Number.isFinite(e.rank) ? e.rank : 1);
      const opt = { icon: icon('warn'), key: `hz-${e.kind}`, life: 1300, rank, ref: e.ref ?? null, hold: e.hold ?? null };
      if (e.phase === 'chase') {
        hud.chaser?.(e.ref, e.hold, e.side);
        const away = e.side > 0 ? 'LEFT' : 'RIGHT';
        return hud.toast(`DOG CHASING · BOOST or GO ${away}`, 'warn', opt);
      }
      const side = e.side < 0 ? ' · LEFT' : e.side > 0 ? ' · RIGHT' : '';
      hud.toast(`${name(e.kind)} AHEAD${side}`, 'warn', opt);
    }),
    on(EV.HAZARD_NEAR_MISS, (e) => {
      const r = e.reward ? `  +${money(e.reward)}` : '';
      const chain = e.streak > 1 ? ` · ${e.streak} in a row` : '';
      hud.toast(`CLOSE CALL${r}${chain}`, 'power', { icon: icon('wind'), key: 'near' });
    }),

    on(EV.PICKUP, (e) => {
      if (e.kind === 'crate') return hud.toast('RESTOCKED', 'good', { icon: icon('bag'), key: 'crate' });
      const d = e.def || {};
      const id = e.id || d.id;
      hud.toast(clean(`${(d.name || id || 'POWER-UP').toUpperCase()}${d.blurb ? ` · ${d.blurb}` : ''}`), 'power', { icon: icon(POWERUP_ICON[id] || 'bolt'), key: `pu-${id || d.name}` });
    }),
    on(EV.POWERUP_END, (e) => {
      const id = e.id || e.def?.id;
      hud.toast(clean(`${e.def?.name || id || 'Power-up'} wore off`), 'info', { icon: icon(POWERUP_ICON[id] || 'bolt'), key: `pu-${id || e.def?.name}` });
    }),

    on(EV.COMBO, (e) => {
      if (e.combo >= 5 && e.combo % 5 === 0) hud.toast(`${e.combo} IN A ROW!`, 'good', { icon: icon('flame'), key: 'combo' });
    }),
    on(EV.COMBO_BREAK, (e) => hud.toast(`COMBO ×${e.combo ?? ''} LOST`, 'info', { key: 'combo' })),
    on(EV.STAR_GAIN, () => hud.toast('STREAK BONUS  +½ STAR', 'good', { icon: icon('star'), key: 'combo' })),
    on(EV.TIMER_WARN, (e) => {
      if (e.left === 30 || e.left === 10) hud.toast(`${e.left} SECONDS LEFT`, 'warn', { icon: icon('clock'), key: 'timer' });
    }),
    on(EV.TRAIN_WARN, () => hud.toast('TRAIN COMING — BRAKE!', 'warn', { icon: icon('train'), key: 'train', life: 2600, rank: 4 })),
    on(EV.TRAIN_GATES, (e) => e.down && hud.toast('GATES DOWN — STOP!', 'warn', { icon: icon('gate'), key: 'train', life: 3800, rank: 4 })),
  ];
  return () => {
    offs.forEach((off) => off());
    hud.project = null;
  };
}

const xy = (p) => (p ? [p.x, p.y] : [innerWidth / 2, innerHeight * 0.3]);
