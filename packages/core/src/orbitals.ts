import { TAU } from './math.ts';
import type { Random } from './rng.ts';

/**
 * Hydrogenic orbitals in atomic units (distances in Bohr radii).
 * The angular and radial forms are exact; their on-screen size is chosen for the game.
 */
export type OrbitalKind = '2p_z' | '3d_z2' | '3d_xz';

interface OrbitalModel {
  /** Radius beyond which the probability is negligible. */
  cutoff: number;
  /** |ψ|² r² (unnormalised) for uniform r, cos θ and φ. */
  weight: (r: number, cosTheta: number, phi: number) => number;
  /** Upper bound of `weight`, for rejection sampling. */
  peak: number;
  /** Textbook ⟨r⟩ = (3n² − l(l+1)) / 2 in Bohr radii. */
  meanRadius: number;
}

export const ORBITALS: Record<OrbitalKind, OrbitalModel> = {
  '2p_z': {
    cutoff: 18,
    weight: (r, c) => r ** 4 * Math.exp(-r) * c * c,
    peak: 4.7,
    meanRadius: 5,
  },
  '3d_z2': {
    cutoff: 32,
    weight: (r, c) => r ** 6 * Math.exp((-2 * r) / 3) * (3 * c * c - 1) ** 2,
    peak: 5300,
    meanRadius: 10.5,
  },
  '3d_xz': {
    cutoff: 32,
    weight: (r, c, phi) => r ** 6 * Math.exp((-2 * r) / 3) * (1 - c * c) * c * c * Math.cos(phi) ** 2,
    peak: 330,
    meanRadius: 10.5,
  },
};

/** Rejection-samples `count` positions from |ψ|². Returns xyz triplets with the z-axis of the orbital pointing up (+y). */
export function sampleOrbital(kind: OrbitalKind, rnd: Random, count: number): Float32Array {
  const model = ORBITALS[kind];
  const out = new Float32Array(count * 3);
  let i = 0;
  let attempts = 0;
  while (i < count) {
    if (attempts++ > count * 1000) throw new Error(`Orbital sampling did not converge for ${kind}`);
    const r = rnd() * model.cutoff;
    const cosTheta = rnd() * 2 - 1;
    const phi = rnd() * TAU;
    if (rnd() * model.peak > model.weight(r, cosTheta, phi)) continue;
    const sinTheta = Math.sqrt(1 - cosTheta * cosTheta);
    out[i * 3] = r * sinTheta * Math.cos(phi);
    out[i * 3 + 1] = r * cosTheta;
    out[i * 3 + 2] = r * sinTheta * Math.sin(phi);
    i++;
  }
  return out;
}
