// Bus -> AudioEngine. Gameplay never calls audio directly. Every handler
// tolerates missing optional payload fields (see core/events.js). Also:
//   - ambient:* events (the living neighbourhood) by prefix, whatever their names;
//   - menu sounds from DOM focus / clicks inside `.screen.gz` and `.pause-overlay`;
//   - the controller's `gb:pad` window event;
//   - the first user gesture creates (or resumes) the AudioContext;
//   - a hidden page suspends the context at once.
import { EV } from '../core/events.js';
import { features } from '../game/features.js';
import { AudioEngine } from './AudioEngine.js';
import { CATALOG, SFX } from './sfx.js';

export function bindAudio(bus, audio) {
  const on = (type, fn) =>
    bus.on(type, (e) => {
      try {
        fn(e || {});
      } catch {
        /* a sound must never break the game */
      }
    });
  const offs = [
    on(EV.SESSION_BEGIN, (e) => audio.setRide?.({ rider: e.rider, session: e.session, street: e.street, hazards: e.hazards })),
    on(EV.SHIFT_START, (e) => {
      audio.setMood?.(e.level?.preset);
      audio.shiftStart?.(e);
    }),
    on(EV.SHIFT_END, (e) => audio.shiftEnd?.(!!e.success)),
    on(EV.THROW, (e) => audio.throw(e.side)),
    on(EV.DELIVERY, (e) => audio.delivery(e)),
    on(EV.MISS, (e) => audio.miss(e.reason ?? e.kind ?? e.type, e)),
    on(EV.ORDER_MISSED, () => audio.orderMissed()),
    on(EV.HAZARD_HIT, (e) => audio.hazard(e)),
    on(EV.HAZARD_TELEGRAPH, (e) => e.phase !== 'chase' && audio.telegraph(e.kind, e.side, e)), // a chasing dog is heard by its barks
    on(EV.HAZARD_NEAR_MISS, (e) => audio.nearMiss(e.streak, e)),
    on(EV.PICKUP, (e) => (e.kind === 'crate' ? audio.crate() : audio.powerupStart(e.id))),
    on(EV.POWERUP_END, (e) => audio.powerupEnd(e.id)),
    on(EV.RIDER_REMOUNT, () => audio.remount()),
    on(EV.COMBO, (e) => audio.combo(e.combo)),
    on(EV.COMBO_BREAK, () => audio.comboBreak()),
    on(EV.STAR_GAIN, () => audio.starGain()),
    on(EV.TIMER_WARN, (e) => audio.timerWarn(e.left)),
    on(EV.BOOST_START, () => audio.boostStart()),
    on(EV.BOOST_END, () => audio.boostEnd?.()),
    on(EV.TRAIN_WARN, (e) => audio.trainWarn(e)),
    on(EV.TRAIN_GATES, (e) => audio.gates(e.down !== false, e)),
    on(EV.TRAIN_PASS, (e) => audio.trainPass(e)),
    on(EV.RIDER_CRASH, (e) => audio.riderCrash?.(e)),
    on(EV.RIDER_IMPACT, (e) => audio.riderImpact?.(e)),
    on(EV.RIDER_STAGGER, (e) => audio.stagger?.(e)),
    on(EV.RIDER_FLINCH, (e) => audio.flinch?.(e)),
    on(EV.BREAK, (e) => audio.glassBreak?.(e)),
    on(EV.LIGHTNING, (e) => audio.lightning?.(e)),
  ];
  // The living neighbourhood's events, whatever they turn out to be called.
  if (bus.onAny) {
    offs.push(
      bus.onAny((type, e) => {
        if (typeof type !== 'string' || !type.startsWith('ambient:')) return;
        try {
          audio.ambient?.(type, e || {});
        } catch {
          /* never break the game */
        }
      })
    );
  }
  offs.push(bindDom(audio));
  // Harness/dev handle (dead-code-eliminated from the production bundle).
  if (import.meta.env.DEV || import.meta.env.MODE === 'harness') {
    if (typeof window !== 'undefined') window.__gbAudio = { engine: audio, AudioEngine, CATALOG, SFX };
  }
  return () => offs.forEach((off) => off());
}

function bindDom(audio) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => {};
  const menu = (el) => el?.closest?.('.screen.gz, .pause-overlay');
  const clock = () => performance.now();
  let lastPointer = -1e9;
  let lastChoose = -1e9;
  let lastMove = -1e9;
  const uiOn = () => features.audioWorld !== false;

  // The first gesture creates the context (autoplay policy); later ones
  // resume it if the browser suspended it.
  const gesture = () => {
    audio.init?.();
    if (audio.ctx && audio.ctx.state !== 'running') audio.resume?.();
  };
  const onPointer = () => {
    lastPointer = clock();
    gesture();
  };
  const onFocus = (e) => {
    const el = e.target;
    if (!uiOn() || !menu(el) || !el.matches?.('button, a, input, select, [tabindex]')) return;
    const now = clock();
    // A click focuses too (choose covers it); a new screen focuses its first button.
    if (now - lastPointer < 400 || now - lastChoose < 300 || now - lastMove < 45) return;
    lastMove = now;
    audio.ui?.('uiMove');
  };
  const onClick = (e) => {
    const el = e.target?.closest?.('button, a, [data-act]');
    if (!uiOn() || !el || !menu(el) || el.disabled) return;
    const act = el.dataset?.act;
    lastChoose = clock();
    if (act === 'resume') return; // the resume sound plays as the shift restarts
    audio.ui?.(act === 'back' || act === 'quit' ? 'uiBack' : act === 'buy' ? 'uiBuy' : 'uiChoose');
  };
  const onPad = (e) => uiOn() && audio.ui?.(e.detail?.connected ? 'padOn' : 'padOff');
  const onVis = () => {
    if (document.hidden) audio.suspend?.(true);
  };
  window.addEventListener('pointerdown', onPointer, true);
  window.addEventListener('keydown', gesture, true);
  window.addEventListener('touchend', gesture, true);
  document.addEventListener('focusin', onFocus, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('gb:pad', onPad);
  return () => {
    window.removeEventListener('pointerdown', onPointer, true);
    window.removeEventListener('keydown', gesture, true);
    window.removeEventListener('touchend', gesture, true);
    document.removeEventListener('focusin', onFocus, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('gb:pad', onPad);
  };
}
