/** World extents in metres. The playable square is `size` x `size`; the far ring is scenery. */
export const WORLD = {
  size: 420,
  half: 210,
  bound: 196,
  ceiling: 160,
  farInner: 205,
  farOuter: 900,
} as const;

export const SITES = {
  lake: { x: -72, z: 58, r: 52 },
  monolith: { x: 78, z: -58, r: 24 },
  gate: { x: -46, z: -128, r: 11 },
  summit: { x: 0, z: 0, r: 14 },
  grove: { x: 95, z: 60, r: 70 },
  ruins: { x: -60, z: 40, r: 18 },
} as const;

export type SiteId = keyof typeof SITES;

/** Glowing ley lines between sites, as [from, to] pairs. */
export const LEY_LINES: ReadonlyArray<readonly [SiteId, SiteId]> = [
  ['summit', 'monolith'],
  ['summit', 'gate'],
  ['monolith', 'lake'],
];
