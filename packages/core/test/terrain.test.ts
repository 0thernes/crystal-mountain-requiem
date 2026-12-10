import { describe, expect, it } from 'vitest';
import {
  buildHeightfield,
  ColliderGrid,
  isGroundSuitable,
  makeHeightFn,
  mulberry32,
  sampleHeight,
  sampleNormal,
  Simplex2,
  SITES,
  WORLD,
} from '../src/index.ts';

describe('simplex noise', () => {
  it('stays within [-1, 1] and is seed-deterministic', () => {
    const a = new Simplex2(mulberry32(4));
    const b = new Simplex2(mulberry32(4));
    for (let i = 0; i < 5000; i++) {
      const x = i * 0.137;
      const y = i * 0.059;
      const v = a.noise(x, y);
      expect(Math.abs(v)).toBeLessThanOrEqual(1.0001);
      expect(b.noise(x, y)).toBe(v);
    }
  });
});

describe('terrain', () => {
  const water = 6;
  const hf = buildHeightfield(7, water, 161);

  it('is deterministic per seed and differs between seeds', () => {
    expect(makeHeightFn(7, water)(10, 20)).toBe(makeHeightFn(7, water)(10, 20));
    expect(makeHeightFn(8, water)(10, 20)).not.toBe(makeHeightFn(7, water)(10, 20));
  });

  it('carves the lake below the water level', () => {
    expect(sampleHeight(hf, SITES.lake.x, SITES.lake.z)).toBeLessThan(water - 4);
  });

  it('raises the massif well above its surroundings', () => {
    expect(sampleHeight(hf, 0, 0)).toBeGreaterThan(25);
    expect(hf.max).toBeGreaterThan(40);
  });

  it('samples grid points exactly and clamps outside the world', () => {
    const fn = makeHeightFn(7, water);
    const x = -WORLD.half + 40 * hf.step;
    const z = -WORLD.half + 70 * hf.step;
    expect(sampleHeight(hf, x, z)).toBeCloseTo(fn(x, z), 4);
    expect(Number.isFinite(sampleHeight(hf, 9999, -9999))).toBe(true);
  });

  it('returns unit normals', () => {
    const n = sampleNormal(hf, 12, -30);
    expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 9);
  });

  it('refuses ground life underwater or outside the world', () => {
    const rules = { waterLevel: water, snowLine: hf.max * 0.62 };
    expect(isGroundSuitable(hf, SITES.lake.x, SITES.lake.z, rules)).toBe(false);
    expect(isGroundSuitable(hf, 500, 0, rules)).toBe(false);
  });
});

describe('colliders', () => {
  it('pushes a body out of a cylinder but ignores it above the top', () => {
    const grid = new ColliderGrid();
    grid.add({ x: 0, z: 0, r: 1, top: 10 });
    const inside = grid.resolve(0.5, 0, 2, 0.5);
    expect(inside.hit).toBe(true);
    expect(Math.hypot(inside.x, inside.z)).toBeCloseTo(1.5, 9);
    expect(grid.resolve(0.5, 0, 12, 0.5).hit).toBe(false);
    expect(grid.near(30, 30, 2)).toEqual([]);
  });

  it('finds cylinders across cell borders', () => {
    const grid = new ColliderGrid(4);
    grid.add({ x: 3.9, z: 3.9, r: 1, top: 5 });
    expect(grid.near(4.5, 4.5, 0.5)).toHaveLength(1);
  });
});
