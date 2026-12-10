/** Render and density settings per quality tier, from richest to lightest. */
export const TIERS = [
  {
    name: 'Ultra',
    pixelRatio: 2,
    shadows: true,
    shadowMap: 2048,
    smaa: true,
    rays: true,
    terrain: 321,
    water: 160,
    grass: 56000,
    trees: 170,
    mushrooms: 520,
    flowers: 1600,
    spores: 2600,
    mist: 300,
    fireflies: 700,
    dust: 900,
    flock: 64,
    jellies: 36,
    stags: 6,
    crystals: 320,
    shards: 44,
    orbital: 5200,
  },
  {
    name: 'High',
    pixelRatio: 1.5,
    shadows: true,
    shadowMap: 1024,
    smaa: true,
    rays: true,
    terrain: 289,
    water: 128,
    grass: 38000,
    trees: 140,
    mushrooms: 420,
    flowers: 1200,
    spores: 2000,
    mist: 240,
    fireflies: 520,
    dust: 700,
    flock: 52,
    jellies: 30,
    stags: 5,
    crystals: 260,
    shards: 36,
    orbital: 4200,
  },
  {
    name: 'Balanced',
    pixelRatio: 1.25,
    shadows: false,
    shadowMap: 1024,
    smaa: false,
    rays: true,
    terrain: 225,
    water: 96,
    grass: 20000,
    trees: 100,
    mushrooms: 300,
    flowers: 800,
    spores: 1200,
    mist: 160,
    fireflies: 320,
    dust: 450,
    flock: 40,
    jellies: 22,
    stags: 4,
    crystals: 190,
    shards: 28,
    orbital: 2600,
  },
  {
    name: 'Mobile',
    pixelRatio: 1,
    shadows: false,
    shadowMap: 1024,
    smaa: false,
    rays: false,
    terrain: 161,
    water: 64,
    grass: 9000,
    trees: 60,
    mushrooms: 160,
    flowers: 400,
    spores: 600,
    mist: 90,
    fireflies: 160,
    dust: 220,
    flock: 24,
    jellies: 12,
    stags: 3,
    crystals: 110,
    shards: 16,
    orbital: 1200,
  },
] as const;

export type Tier = (typeof TIERS)[number];
export type TierIndex = 0 | 1 | 2 | 3;

export interface QualityChange {
  tier: TierIndex;
  /** Multiplier on the tier's pixel ratio. */
  scale: number;
}

const EVALUATE_EVERY = 2.5;
const MIN_SCALE = 0.7;

/**
 * Adaptive quality: first trade resolution, then tiers. Hysteresis (several good windows before
 * stepping up) keeps it from oscillating.
 */
export class AdaptiveQuality {
  private elapsed = 0;
  private frames = 0;
  private goodWindows = 0;
  private current: QualityChange;

  constructor(tier: TierIndex) {
    this.current = { tier, scale: 1 };
  }

  reset(tier: TierIndex): void {
    this.current = { tier, scale: 1 };
    this.elapsed = this.frames = this.goodWindows = 0;
  }

  /** Feed one frame; returns a new setting when it changes. */
  sample(dt: number): QualityChange | null {
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed < EVALUATE_EVERY) return null;
    const frameTime = this.elapsed / this.frames;
    this.elapsed = this.frames = 0;
    let { tier, scale } = this.current;

    if (frameTime > 1 / 32) {
      this.goodWindows = 0;
      if (scale > MIN_SCALE + 0.01) scale = Math.max(MIN_SCALE, scale - 0.15);
      else if (tier < 3) {
        tier = (tier + 1) as TierIndex;
        scale = 1;
      }
    } else if (frameTime < 1 / 55) {
      this.goodWindows++;
      if (this.goodWindows >= 3) {
        this.goodWindows = 0;
        if (scale < 1) scale = Math.min(1, scale + 0.15);
        else if (frameTime < 1 / 90 && tier > 0) tier = (tier - 1) as TierIndex;
      }
    } else this.goodWindows = 0;

    if (tier === this.current.tier && scale === this.current.scale) return null;
    this.current = { tier, scale };
    return this.current;
  }
}
