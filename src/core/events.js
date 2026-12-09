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
};

export const EVENT_NAMES = Object.values(EV);
