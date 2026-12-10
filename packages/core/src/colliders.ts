/** Upright cylinders (tree trunks, crystal spires) indexed in a uniform grid for cheap lookups. */
export interface Cylinder {
  x: number;
  z: number;
  r: number;
  /** World height of the top; above it the cylinder does not collide. */
  top: number;
}

export class ColliderGrid {
  private readonly cells = new Map<string, Cylinder[]>();
  private readonly cellSize: number;
  private maxRadius = 0;

  constructor(cellSize = 8) {
    this.cellSize = cellSize;
  }

  clear(): void {
    this.cells.clear();
    this.maxRadius = 0;
  }

  add(c: Cylinder): void {
    const key = this.key(this.cell(c.x), this.cell(c.z));
    const bucket = this.cells.get(key);
    if (bucket) bucket.push(c);
    else this.cells.set(key, [c]);
    this.maxRadius = Math.max(this.maxRadius, c.r);
  }

  /** All cylinders whose footprint comes within `radius` of (x, z). */
  near(x: number, z: number, radius: number): Cylinder[] {
    const reach = radius + this.maxRadius;
    const out: Cylinder[] = [];
    for (let i = this.cell(x - reach); i <= this.cell(x + reach); i++) {
      for (let j = this.cell(z - reach); j <= this.cell(z + reach); j++) {
        for (const c of this.cells.get(this.key(i, j)) ?? []) {
          if (Math.hypot(c.x - x, c.z - z) < radius + c.r) out.push(c);
        }
      }
    }
    return out;
  }

  /** Pushes a body of `radius` at height `y` out of any cylinder it overlaps. */
  resolve(x: number, z: number, y: number, radius: number): { x: number; z: number; hit: boolean } {
    let px = x;
    let pz = z;
    let hit = false;
    for (const c of this.near(x, z, radius)) {
      if (y > c.top) continue;
      const dx = px - c.x;
      const dz = pz - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.r + radius;
      if (d >= min) continue;
      hit = true;
      const nx = d > 1e-6 ? dx / d : 1;
      const nz = d > 1e-6 ? dz / d : 0;
      px = c.x + nx * min;
      pz = c.z + nz * min;
    }
    return { x: px, z: pz, hit };
  }

  private cell(v: number): number {
    return Math.floor(v / this.cellSize);
  }

  private key(i: number, j: number): string {
    return `${i},${j}`;
  }
}
