// Event catalogue. Gameplay systems emit these on the Game's EventBus; FX
// (fx/FxDirector), audio (audio/bindings) and UI (ui/bindings) subscribe.
// Payload fields marked ? are optional. `at` is a THREE.Vector3 in world space.
export const EV = {
  /** { level, vehicle } — a shift has been built and is about to run. */
  SHIFT_START: 'shift:start',
  /** { success, reason: 'target'|'time'|'stars'|'fatal', result } */
  SHIFT_END: 'shift:end',
  /** { side, at } — an item left the rider's hand. */
  THROW: 'throw',
  /** { result: 'perfect'|'bonus'|'window', at, lotId, base?, tip?, total?, combo?, cashMult?, cost? } */
  DELIVERY: 'delivery',
  /** { lotId, cost } — a deliverable house slipped past undelivered. */
  ORDER_MISSED: 'order:missed',
  /** { at } — a thrown item landed on nothing. */
  MISS: 'miss',
  /** { kind, def, at, outcome: 'smash'|'bump'|'blocked'|'fatal'|'knockdown'|'damage', cost?, text? } */
  HAZARD_HIT: 'hazard:hit',
  /** { kind: 'crate'|'powerup', id?, def?, at } */
  PICKUP: 'pickup',
  /** { id, def } — a timed power-up wore off. */
  POWERUP_END: 'powerup:end',
  /** { duration } */
  RIDER_KNOCKDOWN: 'rider:knockdown',
  /** {} */
  RIDER_REMOUNT: 'rider:remount',
  /** { railZ } — crossing gates are dropping ahead. */
  TRAIN_WARN: 'train:warn',
  /** { combo } — consecutive flawless deliveries (emitted from 2 up). */
  COMBO: 'combo',
  /** { mode: 'iso'|'chase' } */
  CAMERA_MODE: 'camera:mode',

  // ---- wave 1 (R6). Every listener tolerates missing optional fields. ----
  /** { session, rider, street?, level } — Session.begin: live, read-only references for presentation
   *  systems that need continuous state (rider speed, boost, the next lot). Never mutate them. */
  SESSION_BEGIN: 'session:begin',
  /** {} — Session.tickStamina: the rider started boosting. */
  BOOST_START: 'boost:start',
  /** {} — Session.tickStamina: boost released or out of energy. */
  BOOST_END: 'boost:end',
  /** { left, limit } — Session.tickTime: seconds left crossed 30, 10, 5, 4, 3, 2 or 1. */
  TIMER_WARN: 'timer:warn',
  /** { combo } — Session: a streak of 2 or more ended (miss, window, hit). */
  COMBO_BREAK: 'combo:break',
  /** { amount, stars } — Session: a combo milestone gave back part of a star. */
  STAR_GAIN: 'star:gain',
  /** { kind, at?, side?, lead?, rank?, ref?, phase?, hold? } — R5: a hazard announces itself (`lead` = seconds
   *  until it matters; `rank` 3 fatal · 2 knockdown · 1 damage · 0 harmless; `ref` its live Object3D, so a
   *  warning can stay up until it has passed; the dog's chase: phase 'chase', hold() true while it chases). */
  HAZARD_TELEGRAPH: 'hazard:telegraph',
  /** { kind, at?, gap?, reward?, streak? } — Session.nearMiss(kind, at, gap), called by R5 when the
   *  rider slips past a hazard within a small margin; `reward` is the cash it paid. */
  HAZARD_NEAR_MISS: 'hazard:nearMiss',
  /** { railZ, down } — R5: crossing gates start to drop (down: true) / lift again (down: false). */
  TRAIN_GATES: 'train:gates',
  /** { railZ, at? } — R5: the train reaches the crossing. */
  TRAIN_PASS: 'train:pass',

  // ---- mid-review fixes (F2) ----
  /** { side, nextSide, fixed, invert } — Throws: the live throw side (`throws.aimSide`) or the next
   *  open order's side changed. side: where a throw released now goes (±1); nextSide: the next open
   *  order's side (0 = none); fixed: one-sided level; invert: mirrored controls. */
  THROW_AIM: 'throw:aim',

  // ---- wave 2 (B4: impact). Presentation events for audio / HUD. ----
  /** { kind: 'rear'|'headon'|'side'|'trip'|'shunt', side, at, speed, duration } — Rider.knockdown:
   *  the wipe-out starts (kind = which way the hit sends you; side = world side the courier goes). */
  RIDER_CRASH: 'rider:crash',
  /** { part: 'body'|'bike', at, strength 0..1, kind } — during a wipe-out: the courier hits the
   *  ground / the bike lands on its side and starts to slide (thud / scrape). */
  RIDER_IMPACT: 'rider:impact',
  /** { kind, side, at, strength } — a hit the rider rides through (damage / shield): bike knocked about. */
  RIDER_STAGGER: 'rider:stagger',
  /** { side, at } — a near miss: the courier flinches away and looks back (side = the hazard's world side). */
  RIDER_FLINCH: 'rider:flinch',
  /** { kind: 'window', at, lotId } — Breakables: a pane shattered (the hole stays for the shift). */
  BREAK: 'break',
  /** { power: 0..1 } — a lightning flash began (render/Rain); thunder follows in the audio. */
  LIGHTNING: 'weather:lightning',

  // ---- wave 2 (B2: the living neighbourhood). Presentation-only events for audio. Every payload
  //      carries `at` (THREE.Vector3, world). None is emitted more than once per thing per pass. ----
  /** { at, kind: 'yard'|'chase'|'nip'|'give_up', side? } — a dog barks (a yard dog running its fence,
   *  the chasing dog: 'chase' as it bolts, 'nip' when it gets you, 'give_up' as it trots home). */
  AMBIENT_BARK: 'ambient:bark',
  /** { at, kind: 'sprinkler'|'hose', on } — a sprinkler / a garden hose is running near the courier. */
  AMBIENT_SPRINKLER: 'ambient:sprinkler',
  /** { at, kind: 'play'|'shout'|'ball' } — kids playing in a yard; 'shout' = the kid at the kerb after
   *  the ball; 'ball' = the ball's first bounce into the road. */
  AMBIENT_KIDS: 'ambient:kids',
  /** { at, n } — neighbours chatting / people at a bench as you pass. */
  AMBIENT_CHATTER: 'ambient:chatter',
  /** { at, kind: 'scatter', n } — a flock of birds takes off. */
  AMBIENT_BIRDS: 'ambient:birds',
  /** { at, kind: 'open'|'close', lotId, open } — a customer's front door opens (they step out) / closes (they go back in). */
  AMBIENT_DOOR: 'ambient:door',
  /** { at, lotId, side, kind: 'cheer'|'thanks'|'shrug'|'angry'|'missed', mood: 'happy'|'shrug'|'angry' }
   *  — a customer reacts to their order (bullseye / good / near miss / smashed window / never
   *  delivered); `mood` follows the audio convention (cheer/thanks happy; angry/missed angry). */
  AMBIENT_CUSTOMER: 'ambient:customer',
  /** { lotId } — Session (features.fairMisses): an order slipped past while the bag was empty; no penalty, no combo break. */
  ORDER_OUT_OF_STOCK: 'order:outOfStock',
};

// Richer optional payload fields wave-1 emitters may add to the events above
// (R6 listeners read them when present, never require them):
//   delivery     quality?: 0..1 (1 = dead centre of the mat), bullseye?: bool (Session sets it)
//   miss         reason?: 'short'|'long'|'wide', nearestLot?
//   pickup       burst?: bool, color?
//   shift:end    endReason, endLabel (top level as well as in `result`)

export const EVENT_NAMES = Object.values(EV);
