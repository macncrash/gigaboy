// Bus -> AudioEngine. Gameplay never calls audio directly. Every handler
// tolerates missing optional payload fields (see core/events.js).
import { EV } from '../core/events.js';

export function bindAudio(bus, audio) {
  const on = (type, fn) => bus.on(type, (e) => fn(e || {}));
  const offs = [
    on(EV.SESSION_BEGIN, (e) => audio.setRide?.({ rider: e.rider, session: e.session })),
    on(EV.SHIFT_START, (e) => {
      audio.setMood?.(e.level?.preset);
      audio.shiftStart?.();
    }),
    on(EV.SHIFT_END, (e) => audio.shiftEnd?.(!!e.success)),
    on(EV.THROW, (e) => audio.throw(e.side)),
    on(EV.DELIVERY, (e) => audio.delivery(e)),
    on(EV.MISS, (e) => audio.miss(e.reason ?? e.kind ?? e.type)),
    on(EV.ORDER_MISSED, () => audio.orderMissed()),
    on(EV.HAZARD_HIT, (e) => audio.hazard(e)),
    on(EV.HAZARD_TELEGRAPH, (e) => audio.telegraph(e.kind, e.side)),
    on(EV.HAZARD_NEAR_MISS, (e) => audio.nearMiss(e.streak)),
    on(EV.PICKUP, (e) => (e.kind === 'crate' ? audio.crate() : audio.powerupStart(e.id))),
    on(EV.POWERUP_END, (e) => audio.powerupEnd(e.id)),
    on(EV.RIDER_REMOUNT, () => audio.remount()),
    on(EV.COMBO, (e) => audio.combo(e.combo)),
    on(EV.COMBO_BREAK, () => audio.comboBreak()),
    on(EV.STAR_GAIN, () => audio.starGain()),
    on(EV.TIMER_WARN, (e) => audio.timerWarn(e.left)),
    on(EV.BOOST_START, () => audio.boostStart()),
    on(EV.TRAIN_WARN, () => audio.trainWarn()),
    on(EV.TRAIN_GATES, (e) => audio.gates(e.down !== false)),
    on(EV.TRAIN_PASS, () => audio.trainPass()),
  ];
  return () => offs.forEach((off) => off());
}
