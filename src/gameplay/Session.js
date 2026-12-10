// Session: the rules of a shift — money, stars, combo, ammo, energy,
// power-ups and end conditions (with an endReason). Gameplay systems call in;
// Session emits bus events that FX / audio / UI react to.
import * as THREE from 'three';
import { POWERUPS } from '../data/powerups.js';
import { EV } from '../core/events.js';
import { features } from '../game/features.js';
import { MISSED_BEHIND } from '../world/layout.js';

export const KNOCKDOWN_TIME = 1.6; // seconds stunned after a wipeout
export const MISS_PENALTY = 5; // cash docked for letting an order slip past
export const WINDOW_PENALTY = 15;
const DEFAULT_DAMAGE = { stars: 0.5, cost: 6 };

// Risk rewards. They pay cash and energy, never stars, except the combo
// milestone below, which gives back half a star — a clean streak can undo one
// scrape, but nothing can be farmed past five.
export const COMBO_STEP = 0.15; // tip multiplier added per consecutive flawless delivery
export const COMBO_CAP = 2.5;
export const COMBO_STAR_EVERY = 5; // every 5th in a streak restores half a star
export const BULLSEYE_QUALITY = 0.85; // delivery.quality at or above this = bullseye
export const BULLSEYE_TIP = 3;
export const NEAR_MISS_CASH = 2; // × streak (≤ 4) × Double Tips
export const NEAR_MISS_WINDOW = 4; // seconds: near misses closer together than this chain
export const NEAR_MISS_ENERGY = 0.12;
const TIMER_MARKS = [30, 10, 5, 4, 3, 2, 1];
const _next = new THREE.Vector3();

export class Session {
  constructor(bus) {
    this.bus = bus;
    this.active = false;
    this.rider = null;
    this.s = null;
  }

  begin({ vehicle, shift, boostDrain, rider, street = null }) {
    this.rider = rider;
    this.street = street ?? this.street ?? null; // optional: the HUD's next-house indicator reads it
    this.level = shift;
    this.boosting = false;
    this._timerMark = 0;
    this._lastNear = -1e9;
    this.target = shift.target;
    this.timeLimit = shift.timeLimit ?? null;
    this.boostDrain = boostDrain;
    this.endReason = null;
    this.endLabel = null;
    this._emptyTo = -1e9; // s.clock when an empty bag was last restocked
    this.s = {
      ammo: vehicle.ammo,
      maxAmmo: vehicle.ammo,
      stamina: 1,
      score: 0,
      stars: 5,
      delivered: 0,
      perfect: 0,
      missed: 0,
      outOfStock: 0, // orders that slipped past with an empty bag (features.fairMisses)
      basePay: 0,
      tips: 0,
      penalties: 0,
      time: 0,
      combo: 0, // consecutive flawless deliveries
      bestCombo: 0,
      powerups: {}, // id -> seconds remaining
      clock: 0, // seconds of riding this shift (excludes knockdowns and pauses)
      nearMisses: 0,
      nearStreak: 0,
      bullseyes: 0,
      starsRegained: 0,
    };
    this.active = true;
    this.bus.emit(EV.SESSION_BEGIN, { session: this, rider, street: this.street, level: shift });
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
    this.s.clock += dt;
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
    if (boosting !== this.boosting) {
      this.boosting = boosting;
      this.bus.emit(boosting ? EV.BOOST_START : EV.BOOST_END, {});
    }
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
    const left = this.timeLimit - this.s.time;
    while (this._timerMark < TIMER_MARKS.length && left <= TIMER_MARKS[this._timerMark]) {
      const mark = TIMER_MARKS[this._timerMark++];
      if (left > 0 && left > mark - 1) this.bus.emit(EV.TIMER_WARN, { left: mark, limit: this.timeLimit });
    }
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

  // `extra.quality` (0..1, optional, from Throws): how close to the centre of
  // the mat it landed. A bullseye pays a small extra tip.
  delivery(result, at, lot, extra = null) {
    const s = this.s;
    if (result === 'perfect' || result === 'bonus') {
      s.delivered++;
      s.perfect++;
      s.combo++;
      s.bestCombo = Math.max(s.bestCombo, s.combo);
      const bonus = result === 'bonus';
      const cashMult = s.powerups.cash > 0 ? 2 : 1; // Double Tips power-up
      const comboMult = comboMultiplier(s.combo);
      const quality = Number.isFinite(extra?.quality) ? extra.quality : null;
      const bullseye = quality != null && quality >= BULLSEYE_QUALITY;
      if (bullseye) s.bullseyes++;
      const tip = ((bonus ? 12 : 5) + (bullseye ? BULLSEYE_TIP : 0)) * cashMult * comboMult;
      const base = 3 * cashMult;
      s.tips += tip;
      s.basePay += base;
      s.score += base + tip;
      this.bus.emit(EV.DELIVERY, {
        result,
        at,
        lotId: lot?.id ?? null,
        base,
        tip,
        total: base + tip,
        combo: s.combo,
        comboMult,
        cashMult,
        quality,
        bullseye,
      });
      if (s.combo >= 2) this.bus.emit(EV.COMBO, { combo: s.combo, mult: comboMult });
      if (s.combo % COMBO_STAR_EVERY === 0 && s.stars < 5) {
        const amount = Math.min(0.5, 5 - s.stars);
        s.stars += amount;
        s.starsRegained += amount;
        this.bus.emit(EV.STAR_GAIN, { amount, stars: s.stars });
      }
    } else if (result === 'window') {
      this._breakCombo(); // broke the streak
      s.penalties += WINDOW_PENALTY;
      s.score = Math.max(0, s.score - WINDOW_PENALTY);
      this.loseStar(1);
      this.bus.emit(EV.DELIVERY, { result, at, lotId: lot?.id ?? null, cost: WINDOW_PENALTY });
    }
  }

  orderMissed(lot) {
    const s = this.s;
    // Fair misses: nothing in the bag when it went by (now, or at any moment
    // since the porch was level with the rider) is not the player's fault.
    if (features.fairMisses !== false) {
      const since = MISSED_BEHIND / Math.max(1, this.rider?.speed || this.rider?.baseSpeed || 1) + 0.35;
      if (s.ammo <= 0 || s.clock - this._emptyTo < since) {
        s.outOfStock++;
        this.bus.emit(EV.ORDER_OUT_OF_STOCK, { lotId: lot?.id ?? null });
        return;
      }
    }
    this._breakCombo(); // a slipped order breaks the streak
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
    this._breakCombo(); // taking a hit breaks the flawless streak
    s.penalties += d.cost;
    s.score = Math.max(0, s.score - d.cost);
    s.stamina = Math.max(0, s.stamina - 0.3); // taking damage saps your energy
    if (d.fatal) {
      s.stars = 0;
      this.bus.emit(EV.HAZARD_HIT, { ...base, outcome: 'fatal', cost: d.cost, text: hitText(d, def) });
      this.end(false, 'fatal', d.label);
      return 'fatal';
    }
    if (d.knockdown) {
      // Knocked off the bike: lose a star + cash, energy wiped, then a brief
      // stun before remounting. A fatal star loss ends the shift instead.
      s.stamina = 0;
      this.bus.emit(EV.HAZARD_HIT, { ...base, outcome: 'knockdown', cost: d.cost, text: hitText(d, def) });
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
      text: hitText(d, def),
    });
    this.loseStar(d.stars);
    return 'damage';
  }

  // A hazard slipped past within a small margin (R5 decides the margin and
  // calls this once per hazard). Chained near misses pay more; the energy
  // top-up makes threading traffic a way to earn boosts.
  nearMiss(kind, at = null, gap = null) {
    if (!this.active || this.rider?.down) return 0;
    const s = this.s;
    const id = typeof kind === 'string' ? kind : (kind?.id ?? 'hazard');
    s.nearStreak = s.clock - this._lastNear < NEAR_MISS_WINDOW ? s.nearStreak + 1 : 1;
    this._lastNear = s.clock;
    s.nearMisses++;
    const reward = NEAR_MISS_CASH * Math.min(s.nearStreak, 4) * (s.powerups.cash > 0 ? 2 : 1);
    s.tips += reward;
    s.score += reward;
    s.stamina = Math.min(1, s.stamina + NEAR_MISS_ENERGY);
    this.bus.emit(EV.HAZARD_NEAR_MISS, { kind: id, at, gap, reward, streak: s.nearStreak });
    return reward;
  }

  _breakCombo() {
    const s = this.s;
    if (s.combo >= 2) this.bus.emit(EV.COMBO_BREAK, { combo: s.combo });
    s.combo = 0;
  }

  crate(at) {
    if (this.s.ammo <= 0) this._emptyTo = this.s.clock;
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
    if (this.boosting) {
      this.boosting = false;
      this.bus.emit(EV.BOOST_END, {});
    }
    this.bus.emit(EV.SHIFT_END, { success, reason, endReason: reason, endLabel: label, result: this.result(success) });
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

  // The next deliverable lot ahead of the rider (not used, not missed, no order
  // already in the air on its way there), or null.
  nextLot() {
    const lots = this.street?.lots;
    const p = this.rider?.position;
    if (!lots || !p) return null;
    let best = null;
    for (const lot of lots) {
      if (!lot.deliverable || lot.used || lot.missed || lot.pending > 0 || !lot.porch) continue;
      if (lot.porch.z > p.z + 2) continue; // already level with or behind the rider
      if (!best || lot.porch.z > best.porch.z) best = lot;
    }
    return best;
  }

  hudState() {
    const s = this.s;
    const lot = this.nextLot();
    let next = null;
    if (lot) {
      _next.copy(lot.porch);
      next = { pos: _next, side: lot.side, dist: Math.max(0, this.rider.position.z - lot.porch.z), id: lot.id };
    }
    return {
      next,
      maxAmmo: s.maxAmmo,
      boosting: !!this.boosting,
      comboMult: comboMultiplier(Math.max(1, s.combo)),
      timeLimit: this.timeLimit,
      deliverSide: this.level?.deliverSide ?? null,
      invertSteer: !!this.level?.invertSteer,
      clock: s.clock,
      nearStreak: s.nearStreak,
      reload: Number.isFinite(s.reload) ? s.reload : null, // 0..1 if a reload mechanic lands (R4)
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
    this.street = null;
  }
}

/** Tip multiplier for a streak of `combo` flawless deliveries (+15% each, capped at 2.5×). */
export function comboMultiplier(combo) {
  return Math.min(1 + (Math.max(1, combo) - 1) * COMBO_STEP, COMBO_CAP);
}

// "WIPED OUT — MINIVAN -$25"; no "-$0" when a hit costs nothing (the train).
function hitText(d, def) {
  const label = d.label || def.label || 'HIT';
  return d.cost ? `${label} -$${d.cost}` : label;
}
