// Small math helpers shared across systems.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Frame-rate independent exponential smoothing toward `b`.
 * damp(a, b, λ, dt) === lerp(a, b, 1 - e^(-λ·dt)).
 */
export function damp(a, b, lambda, dt) {
  return lerp(a, b, 1 - Math.exp(-lambda * dt));
}

/**
 * The λ that makes damp() match a per-frame `lerp(a, b, f)` at `fps`.
 * (Used to port the old fixed-factor lerps without changing their feel.)
 */
export const lambdaFor = (f, fps = 60) => -Math.log(1 - f) * fps;
