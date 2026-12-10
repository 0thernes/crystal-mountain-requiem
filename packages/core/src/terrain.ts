import { clamp, lerp, smoothstep } from './math.ts';
import { Simplex2 } from './noise.ts';
import { mulberry32 } from './rng.ts';
import { SITES, WORLD } from './world.ts';

export type HeightFn = (x: number, z: number) => number;

export interface Heightfield {
  /** Samples per side. */
  n: number;
  /** Metres between samples. */
  step: number;
  data: Float32Array;
  min: number;
  max: number;
}

/** The water level the lake bed is carved for. Fixed, so the water slider never reshapes the ground. */
const LAKE_LEVEL = 5.5;

/** Builds the analytic terrain function for a seed. */
export function makeHeightFn(seed: number): HeightFn {
  const rnd = mulberry32(seed);
  const sxA = new Simplex2(rnd);
  const sxB = new Simplex2(rnd);
  const sxC = new Simplex2(rnd);

  const fbm = (sx: Simplex2, x: number, z: number, octaves: number): number => {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * sx.noise(x * freq, z * freq);
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  };

  const ridged = (sx: Simplex2, x: number, z: number, octaves: number): number => {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    let weight = 1;
    for (let i = 0; i < octaves; i++) {
      let v = 1 - Math.abs(sx.noise(x * freq, z * freq));
      v = v * v * weight;
      weight = clamp(v * 2, 0, 1);
      sum += amp * v;
      norm += amp;
      amp *= 0.5;
      freq *= 2.15;
    }
    return sum / norm;
  };

  const base = (x: number, z: number): number => {
    const wx = x + 38 * fbm(sxA, x * 0.0045 + 7.1, z * 0.0045 + 3.3, 3);
    const wz = z + 38 * fbm(sxA, x * 0.0045 - 2.2, z * 0.0045 + 9.9, 3);
    const d = Math.hypot(wx, wz);
    const massif = Math.exp(-(d * d) / (2 * 74 * 74)) * 50 * (0.5 + 0.8 * ridged(sxB, wx * 0.018, wz * 0.018, 5));
    const l1 = wx * 0.7 + wz * 0.7 + 118;
    const l2 = wx - 0.42 * wz - 138;
    const ridge1 = Math.exp(-(l1 * l1) / (2 * 38 * 38)) * 24 * (0.45 + ridged(sxC, wx * 0.03 + 5, wz * 0.03, 4));
    const ridge2 = Math.exp(-(l2 * l2) / (2 * 46 * 46)) * 28 * (0.45 + ridged(sxC, wx * 0.026 - 3, wz * 0.026 + 8, 4));
    const hills =
      fbm(sxA, x * 0.011, z * 0.011, 5) * 7.5 + fbm(sxB, x * 0.045, z * 0.045, 3) * 1.8 + fbm(sxC, x * 0.16, z * 0.16, 2) * 0.35;
    return 5 + massif + ridge1 + ridge2 + hills;
  };

  const flats = [SITES.monolith, SITES.gate].map((s) => ({ x: s.x, z: s.z, r: s.r, h: base(s.x, s.z) + 1 }));
  const lake = SITES.lake;

  return (x, z) => {
    let y = base(x, z);
    const lakeDistance = Math.hypot(x - lake.x, z - lake.z);
    const lakeWeight = smoothstep(lake.r + 34, lake.r * 0.55, lakeDistance);
    const bowl = LAKE_LEVEL - 3.2 - 5.5 * smoothstep(lake.r, 0, lakeDistance);
    y = lerp(y, bowl, lakeWeight);
    for (const f of flats) {
      const k = smoothstep(f.r + 16, f.r, Math.hypot(x - f.x, z - f.z));
      y = lerp(y, f.h, k);
    }
    return y;
  };
}

export function createHeightfield(n: number): Heightfield {
  return { n, step: WORLD.size / (n - 1), data: new Float32Array(n * n), min: 0, max: 0 };
}

/** Fills rows [from, to) of a heightfield and updates its min/max. */
export function fillHeightRows(hf: Heightfield, fn: HeightFn, from: number, to: number): void {
  if (from === 0) {
    hf.min = Infinity;
    hf.max = -Infinity;
  }
  for (let j = from; j < to; j++) {
    const z = -WORLD.half + j * hf.step;
    for (let i = 0; i < hf.n; i++) {
      const y = fn(-WORLD.half + i * hf.step, z);
      hf.data[j * hf.n + i] = y;
      if (y < hf.min) hf.min = y;
      if (y > hf.max) hf.max = y;
    }
  }
}

export function buildHeightfield(seed: number, n: number): Heightfield {
  const hf = createHeightfield(n);
  fillHeightRows(hf, makeHeightFn(seed), 0, n);
  return hf;
}

/** Bilinear height lookup, clamped to the world square. */
export function sampleHeight(hf: Heightfield, x: number, z: number): number {
  const { n, step, data } = hf;
  const gx = clamp((x + WORLD.half) / step, 0, n - 1.001);
  const gz = clamp((z + WORLD.half) / step, 0, n - 1.001);
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const i0 = iz * n + ix;
  return lerp(lerp(data[i0]!, data[i0 + 1]!, fx), lerp(data[i0 + n]!, data[i0 + n + 1]!, fx), fz);
}

export function sampleNormal(hf: Heightfield, x: number, z: number): { x: number; y: number; z: number } {
  const e = 1.2;
  const hx = sampleHeight(hf, x + e, z) - sampleHeight(hf, x - e, z);
  const hz = sampleHeight(hf, x, z + e) - sampleHeight(hf, x, z - e);
  const len = Math.hypot(-hx, 2 * e, -hz);
  return { x: -hx / len, y: (2 * e) / len, z: -hz / len };
}

/**
 * Rotation about a creature's local X axis, applied after its yaw, that lays its +Z (head) end
 * along the ground. Negative lifts the nose, as facing uphill requires.
 */
export function slopePitch(normal: { x: number; y: number; z: number }, yaw: number): number {
  return Math.atan2(normal.x * Math.sin(yaw) + normal.z * Math.cos(yaw), normal.y);
}

export interface GroundRules {
  waterLevel: number;
  snowLine: number;
  minAboveWater?: number;
  maxHeight?: number;
  /** Minimum upward component of the surface normal (1 = flat). */
  minNormalY?: number;
}

/** Whether ground life may stand at (x, z): inside the world, dry, not too steep, off the built sites. */
export function isGroundSuitable(hf: Heightfield, x: number, z: number, rules: GroundRules): boolean {
  if (Math.abs(x) > WORLD.bound || Math.abs(z) > WORLD.bound) return false;
  const y = sampleHeight(hf, x, z);
  if (y < rules.waterLevel + (rules.minAboveWater ?? 0.5)) return false;
  if (y > (rules.maxHeight ?? rules.snowLine - 3)) return false;
  if (sampleNormal(hf, x, z).y < (rules.minNormalY ?? 0.72)) return false;
  for (const site of [SITES.monolith, SITES.gate]) {
    if (Math.hypot(x - site.x, z - site.z) < site.r + 2) return false;
  }
  return true;
}
