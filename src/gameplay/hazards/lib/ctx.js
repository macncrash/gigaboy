// Small helpers shared by the hazard definitions.
import { EV } from '../../../core/events.js';
import { KERB_H, Z_SCALE } from '../../../world/layout.js';

/** Hazards used to appear (and act) this far ahead of the rider: the default activateDz. */
export const ACT = 30 * Z_SCALE;

/** The presentation fields and neighbours a definition may use (any may be null). */
export function fxOf(ctx) {
  const h = ctx.world?.hazards ?? null;
  return { glow: h?.glow ?? null, decals: h?.decals ?? null, hazards: h, trains: ctx.world?.trains ?? null };
}

/** Emit hazard:telegraph { kind, at, side, lead }. */
export function telegraph(ctx, kind, at, side = 0, lead = null) {
  const h = ctx.world?.hazards;
  if (h?.telegraph) h.telegraph(kind, at, side, lead);
  else ctx.bus?.emit(EV.HAZARD_TELEGRAPH, { kind, at: at?.clone?.() ?? at, side, lead });
}

/** The rider's base ride speed (m/s), never 0. */
export const baseSpeed = (ctx) => Math.max(1, ctx.rider.baseSpeed || 1);

/** Current forward speed of the rider (m/s), never 0. */
export const riderSpeed = (ctx) => Math.max(0.5, ctx.rider.speed || ctx.rider.baseSpeed || 1);

/** Ground height at lateral position x: the road is 0, the kerb and beyond KERB_H. */
export const groundY = (x) => (Math.abs(x) > 4.1 ? KERB_H : Math.abs(x) > 4.0 ? KERB_H * (Math.abs(x) - 4.0) / 0.1 : 0);

/** Smoothstep. */
export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Visible distance (rider → at.z) for something approaching at `vCar` from
 * `offset` m beyond at.z so it first shows `appear` m from the rider.
 */
export function approachVisible(ctx, activateDz, offset, vCar, appear = 165) {
  const v = baseSpeed(ctx);
  return activateDz + Math.max(10, (appear - activateDz - offset) * v / (v + vCar));
}
