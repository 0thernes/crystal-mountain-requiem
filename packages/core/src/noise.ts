import type { Random } from './rng.ts';

const GRAD: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const F2 = 0.36602540378;
const G2 = 0.2113248654;

/** 2D simplex noise in roughly [-1, 1], with a seeded permutation table. */
export class Simplex2 {
  private readonly p = new Uint8Array(512);

  constructor(rand: Random) {
    const perm = new Uint8Array(256);
    for (let i = 0; i < 256; i++) perm[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = perm[i]!;
      perm[i] = perm[j]!;
      perm[j] = t;
    }
    for (let i = 0; i < 512; i++) this.p[i] = perm[i & 255]!;
  }

  noise(xin: number, yin: number): number {
    const p = this.p;
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t);
    const y0 = yin - (j - t);
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;
    const ii = i & 255;
    const jj = j & 255;
    return (
      70 *
      (this.corner(x0, y0, p[ii + p[jj]!]!) +
        this.corner(x0 - i1 + G2, y0 - j1 + G2, p[ii + i1 + p[jj + j1]!]!) +
        this.corner(x0 - 1 + 2 * G2, y0 - 1 + 2 * G2, p[ii + 1 + p[jj + 1]!]!))
    );
  }

  private corner(x: number, y: number, hash: number): number {
    let t = 0.5 - x * x - y * y;
    if (t <= 0) return 0;
    t *= t;
    const g = GRAD[hash & 7]!;
    return t * t * (g[0] * x + g[1] * y);
  }
}
