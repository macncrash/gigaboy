// Seedable PRNG (mulberry32) + a stateless hash for stable per-object variety.

export class Rng {
  constructor(seed = (Math.random() * 2 ** 32) >>> 0) {
    this.seed(seed);
  }

  seed(s) {
    this._a = s >>> 0;
    return this;
  }

  /** [0, 1) */
  random() {
    this._a = (this._a + 0x6d2b79f5) >>> 0;
    let t = this._a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(a, b) {
    return a + (b - a) * this.random();
  }

  int(n) {
    return Math.floor(this.random() * n);
  }
}

/** Shared gameplay RNG. Debug reseeds it for deterministic runs. */
export const rng = new Rng();

/**
 * Deterministic pseudo-random in [0,1) from a number — keeps house variation
 * stable per run (and reproducible for fair leaderboards).
 */
export function hashRand(n) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
