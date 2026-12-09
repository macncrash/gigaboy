// Bus -> HUD (toasts, porch pops, intro, indicator). Gameplay never calls the HUD directly.
//   hud      the Hud instance
//   project  (Vector3) -> {x, y} | null   world -> screen px
//   aim      () -> {x, y}                 screen pos of the aim marker
// Every handler tolerates missing optional payload fields (wave-1 emitters
// add richer payloads over time; see core/events.js).
import { EV } from '../core/events.js';

const HAZARD_NAME = {
  prius: 'PRIUS', sedan: 'CAR', amazon: 'PARCEL VAN', minivan: 'MINIVAN', cybertruck: 'CYBERTRUCK', train: 'TRAIN',
  roomba: 'ROOMBA', servebot: 'SERVEBOT', drone: 'DRONE', karen: 'KAREN', package: 'PACKAGE', ring: 'RING CAM',
  pothole: 'POTHOLE', bump: 'SPEED BUMP',
};
const MISS_TEXT = { short: 'TOO SHORT', long: 'TOO LONG', wide: 'WIDE' };

export function bindUi(bus, { hud, project, aim }) {
  hud.project = project;
  const pos = (at) => (at ? project(at) : null) || aim?.() || { x: innerWidth / 2, y: innerHeight * 0.3 };
  const money = (v) => `$${(+v || 0).toFixed(2)}`;
  const on = (type, fn) => bus.on(type, (e) => fn(e || {}));

  const offs = [
    on(EV.SHIFT_START, (e) => hud.intro(e.level)),
    on(EV.THROW, () => hud.hideIntro(true)), // first throw: the player has it

    on(EV.DELIVERY, (e) => {
      if (e.result === 'window') return hud.toast(`WINDOW SMASHED  −$${e.cost ?? ''}`, 'bad', { icon: '💥' });
      if (e.result !== 'perfect' && e.result !== 'bonus') return;
      const p = pos(e.at);
      const big = e.result === 'bonus' || e.bullseye;
      hud.pop(`+${money(e.total)}`, 'good', p.x, p.y - 85, big);
      if (e.result === 'bonus') hud.toast('MAILBOX BONUS!', 'good', { icon: '📬' });
      else if (e.bullseye) hud.toast('BULLSEYE!', 'good', { icon: '🎯' });
      if (e.cashMult > 1) hud.pop('×2', 'power', p.x + 60, p.y - 115);
    }),
    on(EV.MISS, (e) => {
      const why = MISS_TEXT[e.reason ?? e.kind ?? e.type];
      const p = e.at ? project(e.at) : null;
      if (p) hud.pop(why ? `${why}!` : 'MISS', 'bad', p.x, p.y - 20);
    }),
    on(EV.ORDER_MISSED, (e) => hud.toast(`MISSED ORDER  −$${e.cost ?? ''}`, 'bad', { icon: '📦', key: 'missed' })),

    on(EV.HAZARD_HIT, (e) => {
      const name = HAZARD_NAME[e.kind] || (e.def?.label || 'HAZARD').replace(/!+$/, '');
      if (e.outcome === 'smash') return hud.toast(`SMASHED ${name}  +$3`, 'power', { icon: '⭐' });
      if (e.outcome === 'bump') return hud.pop('BUMP!', 'info', ...xy(aim?.()));
      if (e.outcome === 'blocked') return hud.toast('SHIELD BLOCKED IT', 'power', { icon: '🛡️' });
      hud.toast(e.text || `${name}${e.cost ? `  −$${e.cost}` : ''}`, 'bad', { icon: e.outcome === 'fatal' ? '☠️' : '💢' });
    }),
    on(EV.HAZARD_TELEGRAPH, (e) => {
      const name = HAZARD_NAME[e.kind] || 'HAZARD';
      const side = e.side < 0 ? ' ◀' : e.side > 0 ? ' ▶' : '';
      hud.toast(`${name} AHEAD${side}`, 'warn', { icon: '⚠️', key: `tg-${e.kind}`, life: 1300 });
    }),
    on(EV.HAZARD_NEAR_MISS, (e) => {
      const r = e.reward ? `  +${money(e.reward)}` : '';
      const chain = e.streak > 1 ? ` ×${e.streak}` : '';
      hud.toast(`CLOSE CALL${chain}${r}`, 'power', { icon: '💨', key: 'near' });
    }),

    on(EV.PICKUP, (e) => {
      if (e.kind === 'crate') return hud.toast('RESTOCKED', 'good', { icon: '🍔', key: 'crate' });
      const d = e.def || {};
      hud.toast(`${(d.name || e.id || 'POWER-UP').toUpperCase()}${d.blurb ? ` · ${d.blurb}` : ''}`, 'power', { icon: d.icon || '✨' });
    }),
    on(EV.POWERUP_END, (e) => hud.toast(`${e.def?.name || e.id || 'Power-up'} wore off`, 'info', { icon: e.def?.icon || '' })),

    on(EV.COMBO, (e) => {
      if (e.combo >= 5 && e.combo % 5 === 0) hud.toast(`${e.combo} IN A ROW!`, 'good', { icon: '🔥' });
    }),
    on(EV.COMBO_BREAK, (e) => hud.toast(`COMBO ×${e.combo ?? ''} LOST`, 'info', { key: 'cbreak' })),
    on(EV.STAR_GAIN, () => hud.toast('STREAK BONUS  +½ STAR', 'good', { icon: '⭐' })),
    on(EV.TIMER_WARN, (e) => {
      if (e.left === 30 || e.left === 10) hud.toast(`${e.left} SECONDS LEFT`, 'warn', { icon: '⏱' });
    }),
    on(EV.TRAIN_WARN, () => hud.toast('TRAIN COMING — BRAKE (↓)', 'warn', { icon: '🚆', key: 'train', life: 2600 })),
    on(EV.TRAIN_GATES, (e) => e.down && hud.toast('GATES DOWN — STOP!', 'warn', { icon: '🚧', key: 'train', life: 2200 })),
  ];
  return () => {
    offs.forEach((off) => off());
    hud.project = null;
  };
}

const xy = (p) => (p ? [p.x, p.y] : [innerWidth / 2, innerHeight * 0.3]);
