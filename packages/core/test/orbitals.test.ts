import { describe, expect, it } from 'vitest';
import { mulberry32, ORBITALS, sampleOrbital, type OrbitalKind } from '../src/index.ts';

const N = 40_000;

function moments(kind: OrbitalKind) {
  const p = sampleOrbital(kind, mulberry32(12345), N);
  let r = 0;
  let cos2 = 0;
  for (let i = 0; i < N; i++) {
    const [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
    const len = Math.hypot(x, y, z);
    r += len;
    cos2 += (y / len) ** 2;
  }
  return { meanRadius: r / N, cos2: cos2 / N };
}

/** Exact angular expectation values ⟨cos²θ⟩ for each state. */
const ANGULAR: Record<OrbitalKind, number> = { '2p_z': 3 / 5, '3d_z2': 11 / 21, '3d_xz': 3 / 7 };

describe('hydrogen orbital sampling', () => {
  it.each(Object.keys(ORBITALS) as OrbitalKind[])('%s matches the quantum-mechanical expectation values', (kind) => {
    const { meanRadius, cos2 } = moments(kind);
    expect(meanRadius).toBeGreaterThan(ORBITALS[kind].meanRadius * 0.97);
    expect(meanRadius).toBeLessThan(ORBITALS[kind].meanRadius * 1.03);
    expect(Math.abs(cos2 - ANGULAR[kind])).toBeLessThan(0.01);
  });

  it('has a node at the nucleus-centred plane of 2p_z', () => {
    const p = sampleOrbital('2p_z', mulberry32(1), 5000);
    let nearPlane = 0;
    for (let i = 0; i < 5000; i++) {
      const len = Math.hypot(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!);
      if (Math.abs(p[i * 3 + 1]! / len) < 0.05) nearPlane++;
    }
    // cos²θ density: P(|cosθ| < 0.05) = 0.05³ ≈ 0.000125, so essentially none.
    expect(nearPlane).toBeLessThan(5);
  });
});
