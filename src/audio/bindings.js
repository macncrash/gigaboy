// Bus -> AudioEngine. Gameplay never calls audio directly.
import { EV } from '../core/events.js';

export function bindAudio(bus, audio) {
  const offs = [
    bus.on(EV.THROW, () => audio.throw()),
    bus.on(EV.DELIVERY, (e) => {
      if (e.result === 'window') audio.crash();
      else audio.deliver(e.result === 'bonus');
    }),
    bus.on(EV.HAZARD_HIT, (e) => {
      switch (e.outcome) {
        case 'smash':
          return audio.deliver(false);
        case 'bump':
          return audio.thud();
        case 'blocked':
          return audio.restock();
        case 'fatal':
        case 'knockdown':
          audio.hit();
          return audio.crash();
        default:
          return audio.hit();
      }
    }),
    bus.on(EV.PICKUP, () => audio.restock()),
    bus.on(EV.TRAIN_WARN, () => audio.trainHorn()),
  ];
  return () => offs.forEach((off) => off());
}
