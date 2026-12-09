// Bus -> HUD floating text. Gameplay never calls the HUD directly.
//   hud      the Hud instance
//   project  (Vector3) -> {x, y} | null   world -> screen px
//   aim      () -> {x, y}                 screen pos of the aim marker
import { EV } from '../core/events.js';

export function bindUi(bus, { hud, project, aim }) {
  const center = () => ({ x: innerWidth / 2, y: innerHeight * 0.4 });
  const float = (text, kind, pos) => {
    const p = pos || center();
    hud.float(text, kind, p.x, p.y);
  };
  const offs = [
    bus.on(EV.DELIVERY, (e) => {
      if (e.result === 'window') return float(`-$${e.cost} PROPERTY DAMAGE`, 'penalty');
      const total = e.total.toFixed(2);
      const tag = e.combo >= 2 ? ` 🔥x${e.combo}` : e.cashMult > 1 ? ' x2' : '';
      const text = e.result === 'bonus' ? `MAILBOX! +$${total}${tag}` : `+$${total} TIP!${tag}`;
      float(text, 'tip', e.at ? project(e.at) : null);
    }),
    bus.on(EV.HAZARD_HIT, (e) => {
      if (e.outcome === 'smash') return float('SMASH! ⭐', 'tip');
      if (e.outcome === 'bump') return float('BUMP!', 'tip', aim());
      if (e.outcome === 'blocked') return float('🛡️ BLOCKED!', 'tip');
      float(e.text, 'penalty');
    }),
    bus.on(EV.ORDER_MISSED, (e) => float(`MISSED ORDER -$${e.cost}`, 'penalty')),
    bus.on(EV.PICKUP, (e) => {
      if (e.kind === 'crate') float('RESTOCKED 🍔', 'tip', aim());
      else float(`${e.def.icon} ${e.def.name.toUpperCase()}!`, 'tip', aim());
    }),
    bus.on(EV.POWERUP_END, (e) => float(`${e.def.name} over`, 'tip')),
    bus.on(EV.TRAIN_WARN, () => float('🚆 TRAIN! BRAKE (↓)', 'penalty')),
  ];
  return () => offs.forEach((off) => off());
}
