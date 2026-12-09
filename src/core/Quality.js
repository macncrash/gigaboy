// Quality tiers. 'high' reproduces today's settings exactly; lower tiers are
// for later tuning (mobile, weak GPUs).
export const TIERS = {
  high: { pixelRatioCap: 2, shadows: true, shadowMapSize: 2048, antialias: true, drawDistance: 80, particles: 1 },
  medium: { pixelRatioCap: 1.5, shadows: true, shadowMapSize: 1024, antialias: true, drawDistance: 70, particles: 0.6 },
  low: { pixelRatioCap: 1, shadows: false, shadowMapSize: 512, antialias: false, drawDistance: 60, particles: 0.3 },
};

export class Quality {
  constructor(tier = 'high') {
    this.set(tier);
  }

  set(tier) {
    this.tier = TIERS[tier] ? tier : 'high';
    Object.assign(this, TIERS[this.tier]);
    return this;
  }

  pixelRatio() {
    return Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
  }
}
