// Session: the rules of a shift — money, stars, combo, ammo, energy,
// power-ups and end conditions (with an endReason). Gameplay systems call in;
// Session emits bus events that FX / audio / UI react to.
import { POWERUPS } from '../data/powerups.js';
import { EV } from '../core/events.js';

export const KNOCKDOWN_TIME = 1.6; // seconds stunned after a wipeout
export const MISS_PENALTY = 5; // cash docked for letting an order slip past
export const WINDOW_PENALTY = 15;
const DEFAULT_DAMAGE = { stars: 0.5, cost: 6 };

export class Session {
  constructor(bus) {
    this.bus = bus;
    this.active = false;
    this.rider = null;
    this.s = null;
  }

  begin({ vehicle, shift, boostDrain, rider }) {
    this.rider = rider;
    this.target = shift.target;
    this.timeLimit = shift.timeLimit ?? null;
    this.boostDrain = boostDrain;
    this.endReason = null;
    this.endLabel = null;
    this.s = {
      ammo: vehicle.ammo,
      maxAmmo: vehicle.ammo,
      stamina: 1,
      score: 0,
      stars: 5,
      delivered: 0,
      perfect: 0,
      missed: 0,
      basePay: 0,
      tips: 0,
      penalties: 0,
      time: 0,
      combo: 0, // consecutive flawless deliveries
      bestCombo: 0,
      powerups: {}, // id -> seconds remaining
    };
    this.active = true;
  }

  get powerups() {
    return this.s.powerups;
  }

  has(id) {
    return this.s.powerups[id] > 0;
  }

  // ---- per-frame ------------------------------------------------------

  // Tick down active power-ups; announce when one wears off.
  tickPowerups(dt) {
    const pu = this.s.powerups;
    for (const id in pu) {
      pu[id] -= dt;
      if (pu[id] <= 0) {
        delete pu[id];
        this.bus.emit(EV.POWERUP_END, { id, def: POWERUPS[id] });
      }
    }
  }

  // Energy meter: spent fast on boost, recharges slowly, also drained by
  // taking damage — so you only get so many boosts. Returns whether boosting.
  tickStamina(dt, wantBoost) {
    const s = this.s;
    const energyActive = s.powerups.energy > 0;
    const boosting = wantBoost && (s.stamina > 0.02 || energyActive);
    s.stamina = boosting ? Math.max(0, s.stamina - dt * this.boostDrain) : Math.min(1, s.stamina + dt * 0.16);
    // Energy Drink: unlimited boost — keep the meter pinned full while active.
    if (energyActive) s.stamina = 1;
    return boosting;
  }

  // Win condition: hit the delivery target for the shift.
  checkTarget() {
    if (this.s.delivered >= this.target) {
      this.end(true, 'target');
      return true;
    }
    return false;
  }

  // Time limit: run out before the target and the shift fails.
  tickTime(dt) {
    if (this.timeLimit == null) return false;
    this.s.time += dt;
    if (this.s.time >= this.timeLimit) {
      this.end(false, 'time');
      return true;
    }
    return false;
  }

  // ---- gameplay hooks -------------------------------------------------

  canThrow() {
    return this.active && this.s.ammo > 0;
  }

  useAmmo() {
    this.s.ammo--;
  }

  delivery(result, at, lot) {
    const s = this.s;
    if (result === 'perfect' || result === 'bonus') {
      s.delivered++;
      s.perfect++;
      s.combo++;
      s.bestCombo = Math.max(s.bestCombo, s.combo);
      const bonus = result === 'bonus';
      const cashMult = s.powerups.cash > 0 ? 2 : 1; // Double Tips power-up
      // Combo bonus: +15% per consecutive flawless delivery, capped at 2.5x.
      const comboMult = Math.min(1 + (s.combo - 1) * 0.15, 2.5);
      const tip = (bonus ? 12 : 5) * cashMult * comboMult;
      const base = 3 * cashMult;
      s.tips += tip;
      s.basePay += base;
      s.score += base + tip;
      this.bus.emit(EV.DELIVERY, { result, at, lotId: lot?.id ?? null, base, tip, total: base + tip, combo: s.combo, cashMult });
      if (s.combo >= 2) this.bus.emit(EV.COMBO, { combo: s.combo });
    } else if (result === 'window') {
      s.combo = 0; // broke the streak
      s.penalties += WINDOW_PENALTY;
      s.score = Math.max(0, s.score - WINDOW_PENALTY);
      this.loseStar(1);
      this.bus.emit(EV.DELIVERY, { result, at, lotId: lot?.id ?? null, cost: WINDOW_PENALTY });
    }
  }

  orderMissed(lot) {
    const s = this.s;
    s.combo = 0; // a slipped order breaks the streak
    s.missed++;
    s.penalties += MISS_PENALTY;
    s.score = Math.max(0, s.score - MISS_PENALTY);
    this.bus.emit(EV.ORDER_MISSED, { lotId: lot?.id ?? null, cost: MISS_PENALTY });
  }

  // A hazard connected. `def` is a hazard definition ({ id, label, damage }).
  hazardHit(def, at) {
    const s = this.s;
    const kind = def.id;
    const base = { kind, def, at };
    // Star Power: plow straight through hazards for a small bonus.
    if (s.powerups.star > 0) {
      s.score += 3;
      this.bus.emit(EV.HAZARD_HIT, { ...base, outcome: 'smash' });
      return 'smash';
    }
    const d = def.damage || DEFAULT_DAMAGE;
    // Speed bump: a harmless jolt — no penalty.
    if (d.harmless) {
      this.bus.emit(EV.HAZARD_HIT, { ...base, outcome: 'bump' });
      return 'bump';
    }
    // Shield: absorb this hit (even a fatal one) and pop.
    if (s.powerups.shield > 0) {
      delete s.powerups.shield;
      this.bus.emit(EV.HAZARD_HIT, { ...base, outcome: 'blocked' });
      return 'blocked';
    }
    s.combo = 0; // taking a hit breaks the flawless streak
    s.penalties += d.cost;
    s.score = Math.max(0, s.score - d.cost);
    s.stamina = Math.max(0, s.stamina - 0.3); // taking damage saps your energy
    if (d.fatal) {
      s.stars = 0;
      this.bus.emit(EV.HAZARD_HIT, { ...base, outcome: 'fatal', cost: d.cost, text: `${d.label} -$${d.cost}` });
      this.end(false, 'fatal', d.label);
      return 'fatal';
    }
    if (d.knockdown) {
      // Knocked off the bike: lose a star + cash, energy wiped, then a brief
      // stun before remounting. A fatal star loss ends the shift instead.
      s.stamina = 0;
      this.bus.emit(EV.HAZARD_HIT, { ...base, outcome: 'knockdown', cost: d.cost, text: `${d.label} -$${d.cost}` });
      this.loseStar(d.stars);
      if (!this.active) return 'knockdown';
      this.rider?.knockdown(KNOCKDOWN_TIME);
      this.bus.emit(EV.RIDER_KNOCKDOWN, { duration: KNOCKDOWN_TIME });
      return 'knockdown';
    }
    this.bus.emit(EV.HAZARD_HIT, {
      ...base,
      outcome: 'damage',
      cost: d.cost,
      text: `${d.label || def.label || 'HIT'} -$${d.cost}`,
    });
    this.loseStar(d.stars);
    return 'damage';
  }

  crate(at) {
    this.s.ammo = this.s.maxAmmo;
    this.bus.emit(EV.PICKUP, { kind: 'crate', at });
  }

  powerup(id, at) {
    const def = POWERUPS[id];
    if (!def) return;
    this.s.powerups[id] = def.duration; // refresh/extend on re-grab
    if (id === 'energy') this.s.stamina = 1;
    this.bus.emit(EV.PICKUP, { kind: 'powerup', id, def, at });
  }

  loseStar(amount) {
    this.s.stars = Math.max(0, this.s.stars - amount);
    if (this.s.stars <= 0) this.end(false, 'stars');
  }

  // ---- end ------------------------------------------------------------

  end(success, reason, label = null) {
    if (!this.active) return;
    this.active = false;
    this.endReason = reason;
    this.endLabel = label;
    this.bus.emit(EV.SHIFT_END, { success, reason, result: this.result(success) });
  }

  result(success) {
    const s = this.s;
    const net = s.basePay + s.tips - s.penalties;
    return {
      success,
      ...s,
      powerups: { ...s.powerups },
      net,
      target: this.target,
      endReason: this.endReason,
      endLabel: this.endLabel,
    };
  }

  hudState() {
    const s = this.s;
    return {
      ammo: s.ammo,
      stamina: s.stamina,
      score: s.score,
      stars: s.stars,
      delivered: s.delivered,
      target: this.target,
      penalties: s.penalties,
      combo: s.combo,
      timeLeft: this.timeLimit != null ? Math.max(0, this.timeLimit - s.time) : null,
      knockedDown: !!this.rider?.down,
      powerups: Object.entries(s.powerups).map(([id, remaining]) => ({
        id,
        name: POWERUPS[id].name,
        icon: POWERUPS[id].icon,
        remaining,
        duration: POWERUPS[id].duration,
      })),
    };
  }

  reset() {
    this.active = false;
  }

  dispose() {
    this.active = false;
    this.rider = null;
  }
}
