// Throws: the lob, the aim cues, the items in flight and landing resolution
// against the street's lots.
//
// The rules (unchanged in spirit since the original): one fixed lob toward
// the throw side with a constant lateral reach and forward lead, so where an
// order lands depends only on where you ride and when you press. No aim
// assist. What changed is that the lob is now solved against real surfaces
// (throws/ballistics.js): porch decks at their own heights, kerb-level ground,
// the road; the arc and landing marker show exactly that solution.
//
// Throw side on two-sided levels — one rule the HUD can say in a line:
//   "Throws go the way you're steering. Riding straight, they go toward the
//    next open order."  (No open order ahead: the side of the street you are
//    on; dead centre: the last side.)
// Only the SIDE has a default; where the item lands is still pure physics
// (reach, lead, flight time are fixed), so it is not aim assist.
// `throws.aimSide` is the side a throw would go right now: the arc, the HUD
// side chip (event `throw:aim`) and tryThrow() all read this one value.
import * as THREE from 'three';
import { EV } from '../core/events.js';
import { Z_SCALE } from '../world/layout.js';
import { AimGuide } from './throws/AimGuide.js';
import { Flight } from './throws/Flight.js';
import { Targets } from './throws/Targets.js';
import { itemFor } from './throws/items.js';
import { ITEM_R, RELEASE_T, Trajectory, newHit, solveLanding, zoneDist } from './throws/ballistics.js';

export { GRAVITY, THROW_VY, THROW_Y0, LAND_Y, FLIGHT_T } from './throws/ballistics.js';

const MAILBOX_R = 0.6;
const WINDOW_HALF_X = 0.9;
const WINDOW_HALF_Z = 1.1 * Z_SCALE;
const SIDE_DEADBAND = 0.3; // |x| under this counts as the centre line
const STEER_DEADBAND = 0.05;
const AIM_AHEAD = 34; // the arc is at full strength while an open porch is this close
const NEUTRAL_AHEAD = 1; // the neutral-stick side follows open orders down to this far behind the rider (m)

const _hit = newHit();
const _hit2 = newHit();
const _v = new THREE.Vector3();
const _off = new THREE.Vector3();
const _cls = { result: 'miss', lot: null, quality: null };

export class Throws {
  constructor({ scene, root, assets, bus, session, rider, street }) {
    this.scene = scene;
    this.root = root;
    this.assets = assets;
    this.bus = bus;
    this.session = session;
    this.rider = rider;
    this.street = street;
    this.lastTargetPorch = null; // predicted landing (world) for HUD floating text
    this.aimSide = 1;
    this.nextSide = 0; // side of the next open order (0 = none)
    this._sentAim = '';
    this.time = 0;
    this._traj = new Trajectory();
    this._decks = [];
    this._level = null;
    this.aim = new AimGuide(scene);
    this.reticle = this.aim; // CameraDirector keeps `reticle.position` clear of occluders
    this.targets = new Targets(scene);
    this.flight = new Flight(root, scene, assets);
    this.item = itemFor(null);
    // The level (for its item) arrives with session:begin, before begin().
    this._offs = [
      bus.on(EV.SESSION_BEGIN, (e) => (this._level = e.level || null)),
      // Game stops updating throws while the rider is down: drop the aim cue now.
      bus.on(EV.RIDER_KNOCKDOWN, () => this.aim.hide()),
    ];
    rider.listen?.(bus);
  }

  // Per-shift throw geometry. Reach is matched to where porches sit (a touch
  // more for stronger arms); it is NOT inflated by the arm upgrade — that made
  // aiming harder. The arm upgrade widens the catch zone instead.
  begin(vehicle, { deliverSide = null, invertSteer = false } = {}) {
    this.reset();
    this.deliverSide = deliverSide;
    this.invertSteer = !!invertSteer;
    // What is tuned is the lane you throw from — and so how far you steer
    // between deliveries on two-sided streets. The original placeholder porches
    // averaged |x| 5.8 against a reach of 3.75 (e-bike): a lane ~2.05 m off
    // centre. Model porches average |x| 6.45 (6.3–6.6, plus up to 0.8 m of
    // setback), so the reach grows by the same 0.65 m to keep that lane.
    this.reach = 3.95 + vehicle.power * 0.15;
    this.lead = 1.6 * Z_SCALE; // how far ahead of the rider it lands
    this.catchRadius = 1.3 + (vehicle.catchBonus || 0);
    this.aimSide = deliverSide || 1;
    this.item = itemFor(this._level?.item);
    this.flight.model = this.assets.has?.(this.item.model) ? this.item.model : 'proj_bag';
    this.targets.begin({ icon: this.item.icon, radius: this.catchRadius });
  }

  // The side a throw flies toward (see the rule at the top).
  throwSide(steerSign = 0) {
    if (this.deliverSide) return this.deliverSide;
    if (steerSign > STEER_DEADBAND) return 1;
    if (steerSign < -STEER_DEADBAND) return -1;
    const order = this._nextOpenSide();
    if (order) return order;
    const x = this.rider.position?.x ?? 0;
    if (x > SIDE_DEADBAND) return 1;
    if (x < -SIDE_DEADBAND) return -1;
    return this.aimSide;
  }

  // Side of the nearest order ahead that is still open and has nothing in
  // the air toward it (0 = none).
  _nextOpenSide() {
    const lots = this.street.lots;
    const rz = this.rider.position?.z ?? 0;
    let best = null;
    for (const lot of lots) {
      if (!lot.deliverable || lot.used || lot.missed || lot.pending > 0 || !lot.porch) continue;
      if (lot.porch.z > rz + NEUTRAL_AHEAD) continue;
      if (!best || lot.porch.z > best.porch.z) best = lot;
    }
    return best ? Math.sign(best.porch.x) || best.side || 0 : 0;
  }

  // Porch decks near the landing area (any lot with a porch: a delivered
  // porch is still a deck an item can sit on).
  _nearDecks(z) {
    const d = this._decks;
    const pool = this._deckPool || (this._deckPool = []);
    d.length = 0;
    for (const lot of this.street.lots) {
      if (!lot.porch || Math.abs(lot.porch.z - z) >= 10) continue;
      const e = pool[d.length] || (pool[d.length] = { lot: null, c: null });
      e.lot = lot;
      e.c = lot.porch;
      d.push(e);
    }
    return d;
  }

  // Solve a lob launched from (px, pz) toward `side` into `hit`.
  _solve(side, px, pz, hit) {
    this._traj.set(px, pz, side, this.reach, this.lead);
    return solveLanding(this._traj, this._nearDecks(pz - this.lead), this.catchRadius, hit);
  }

  /** Where a throw launched right now would land (item centre, world). */
  predictedLanding(steerSign = 0) {
    const p = this.rider.position;
    this._solve(this.throwSide(steerSign), p.x, p.z, _hit2);
    return _hit2.point.clone();
  }

  // Throw request from input (keyboard Space / click / touch). `rawSteerSign`
  // is the input's steer sign; it is mirrored on inverted-controls levels.
  // The landing is committed now; the item leaves the hand at the throw
  // clip's release frame and eases onto the committed path.
  tryThrow(rawSteerSign = 0) {
    if (!this.session.canThrow() || this.rider.down) return false;
    this.session.useAmmo();
    const steerSign = this.invertSteer ? -rawSteerSign : rawSteerSign;
    const side = this.throwSide(steerSign);
    this.aimSide = side;
    const p = this.rider.position;
    this._solve(side, p.x, p.z, _hit);
    // The lot this lob is already going to land on must not be written off as
    // a missed order while the item is still in the air.
    const bound = _hit.riser ? null : this.landingTarget(_hit.point);
    const pending = bound && bound.result !== 'miss' && bound.result !== 'window' ? bound.lot : null;
    if (pending) pending.pending = (pending.pending || 0) + 1;
    this.flight.launch({
      traj: this._traj,
      hit: _hit,
      side,
      hand: (out) => this.rider.handWorld?.(side, out) ?? null,
      onLand: (it) => {
        if (pending) pending.pending--;
        return this._onLand(it);
      },
    });
    this.bus.emit(EV.THROW, { side, at: new THREE.Vector3(p.x, this._traj.s.y, p.z) });
    return true;
  }

  // steer: world-space steer this frame (drives the two-sided throw side).
  update(dt, steer) {
    this.time += dt;
    this.targets.update(dt, this.street.lots, this.rider.position.z);
    if (!this.deliverSide) this.aimSide = this.throwSide(steer);
    this._sendAim();
    this.rider.lookToward?.(this.targets.next?.porch ?? null);
    this._updateAim(dt);
    this.flight.update(dt, this.rider.position.z);
  }

  /**
   * Presentation only, for frames where the world is frozen around a downed
   * rider (Game skips update() then): items already in the air keep flying
   * and land, rings and pins keep animating. Contract request: Game calls
   * this from its rider.down branch.
   */
  present(dt) {
    this.time += dt;
    this.targets.update(dt, this.street.lots, this.rider.position.z);
    this.flight.update(dt, this.rider.position.z);
  }

  // Tell the HUD when the throw side (or the next order's side) changes.
  _sendAim() {
    const next = this.targets.next;
    this.nextSide = next?.porch ? Math.sign(next.porch.x) || next.side || 0 : 0;
    const key = `${this.aimSide}|${this.nextSide}`;
    if (key === this._sentAim) return;
    this._sentAim = key;
    this.bus.emit(EV.THROW_AIM, { side: this.aimSide, nextSide: this.nextSide, fixed: !!this.deliverSide, invert: !!this.invertSteer });
  }

  // The arc + landing marker for a throw released now.
  _updateAim(dt) {
    const r = this.rider;
    if (!r.object || r.down || !this.session.canThrow()) {
      this.aim.hide();
      return;
    }
    const side = this.aimSide;
    const p = r.position;
    this._solve(side, p.x, p.z, _hit);
    const result = _hit.riser ? 'miss' : this._classify(_hit.point, _cls).result;
    // Where the item would really leave the hand: a little out to the throw
    // side, shoulder high, and as far ahead as the rider rides before release.
    this._traj.at(RELEASE_T, _v);
    _off.set(p.x + side * 0.42 - _v.x, p.y + 1.55 - _v.y, p.z - (r.speed || 0) * RELEASE_T - _v.z);
    const next = this.targets.next;
    const ahead = next ? p.z - next.porch.z : Infinity;
    const strength = ahead < AIM_AHEAD && ahead > -2 ? 1 : 0.35;
    this.aim.show(dt, this._traj, true, _off, _hit, result, strength, this.time);
    this.lastTargetPorch = (this.lastTargetPorch || new THREE.Vector3()).copy(_hit.point).setY(_hit.point.y + 0.3);
  }

  /**
   * Classify a landing point (item centre, world) against the open lots:
   * { result: 'bonus'|'perfect'|'window'|'miss', lot, quality? }. Shared by
   * the aim marker, the harness and real landings.
   */
  landingTarget(pos) {
    const { result, lot, quality } = this._classify(pos, _cls);
    return result === 'miss' ? { result, lot: null } : quality == null ? { result, lot } : { result, lot, quality };
  }

  _classify(pos, out) {
    out.lot = null;
    out.quality = null;
    for (const lot of this.street.lots) {
      if (lot.used || lot.missed || !lot.deliverable) continue;
      out.lot = lot;
      if (lot.mailbox && zoneDist(pos.x, pos.z, lot.mailbox) < MAILBOX_R) {
        out.result = 'bonus';
        out.quality = 1;
        return out;
      }
      const d = zoneDist(pos.x, pos.z, lot.porch);
      // On the deck (or a porch flush with the ground) — not at the foot of it.
      if (d < this.catchRadius && pos.y >= lot.porch.y + ITEM_R - 0.2) {
        out.result = 'perfect';
        out.quality = 1 - d / this.catchRadius;
        return out;
      }
      const win = lot.window;
      if (win && Math.abs(pos.x - win.x) < WINDOW_HALF_X && Math.abs(pos.z - win.z) < WINDOW_HALF_Z) {
        out.result = 'window';
        return out;
      }
    }
    out.result = 'miss';
    out.lot = null;
    return out;
  }

  // Why a throw missed, against the nearest open porch on that side.
  _missReason(pos, side) {
    let best = null;
    let bd = Infinity;
    for (const lot of this.street.lots) {
      if (lot.used || !lot.deliverable || !lot.porch) continue;
      if (side && Math.sign(lot.porch.x) !== side) continue;
      const d = zoneDist(pos.x, pos.z, lot.porch);
      if (d < bd) {
        bd = d;
        best = lot;
      }
    }
    if (!best) return { reason: 'wide', lot: null };
    const r = this.catchRadius;
    const dx = (Math.abs(pos.x) - Math.abs(best.porch.x)) / r;
    const dz = (pos.z - best.porch.z) / (r * Z_SCALE);
    return { reason: Math.abs(dz) > Math.abs(dx) ? 'wide' : dx < 0 ? 'short' : 'long', lot: best };
  }

  // A thrown item came down: resolve it (once) and tell Flight how to finish.
  _onLand(it) {
    const at = it.hit.point.clone();
    const facade = (lot) => (lot?.porch ? Math.abs(lot.porch.x) + 0.8 : 7.4);
    const hit = it.hit.riser ? { result: 'miss', lot: null } : this.landingTarget(at);
    if (hit.result === 'miss') {
      const why = it.hit.riser ? { reason: 'short', lot: it.hit.deck?.lot ?? null } : this._missReason(at, it.side);
      this.bus.emit(EV.MISS, { at, reason: why.reason, nearestLot: why.lot?.id ?? null });
      this.rider.react?.('miss', it.side);
      return { kind: it.hit.deck ? 'deck' : 'bounce', facadeX: facade(why.lot) };
    }
    const lot = hit.lot;
    lot.used = true;
    if (hit.result === 'window') {
      this.session.delivery('window', at, lot);
      this.rider.react?.('window', it.side);
      return { kind: 'bounce', facadeX: facade(lot) };
    }
    this.markDelivered(lot);
    this.session.delivery(hit.result, at, lot, { quality: hit.quality });
    this.rider.react?.(hit.result === 'bonus' || hit.quality >= 0.85 ? 'perfect' : 'good', it.side);
    if (hit.result === 'bonus') return { kind: 'mailbox', mailbox: this._popFlag(lot) || lot.mailbox };
    return { kind: 'deck' };
  }

  markDelivered(lot) {
    this.targets.delivered(lot);
  }

  // Mailbox bullseye: raise the flag on that lot's mailbox (the street owns
  // the batched mailbox: lot.raiseFlag) and return where the item drops in.
  _popFlag(lot) {
    const slot = lot.raiseFlag?.();
    if (slot?.isVector3) return slot.clone();
    return lot.mailbox ? lot.mailbox.clone().setY(lot.mailbox.y + 1.1) : null;
  }

  // Debug/harness: drop anything in flight (and settled items).
  clearProjectiles() {
    this.flight.clear();
  }

  /** In flight + settled items (harness inspection). */
  get projectiles() {
    return this.flight.items;
  }

  reset() {
    this.flight.clear();
    this.targets.reset();
    this.aim.hide();
    this.lastTargetPorch = null;
    this.nextSide = 0;
    this._sentAim = '';
    this.time = 0;
  }

  dispose() {
    this.reset();
    for (const off of this._offs) off();
    this.aim.dispose();
    this.targets.dispose();
    this.flight.dispose();
  }
}
