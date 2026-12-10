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

type Point = { x: number; y: number; z: number };

/**
 * Whether a point is going through the gate: anywhere inside the ring in flight, or on foot across
 * the ground under it. `yaw` is the direction the gate faces.
 */
export function passesGate(point: Point, center: Point, yaw: number): boolean {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const dz = point.z - center.z;
  // A slab deep enough that the fastest flight cannot step over it between two frames.
  if (Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) >= 2) return false;
  const across = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
  return Math.hypot(across, dy) < 6.5 || (dy < 0 && dy > -7.5 && across < 3.5);
}
