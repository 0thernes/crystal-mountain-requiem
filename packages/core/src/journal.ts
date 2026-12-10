import { SITES, type SiteId } from './world.ts';

export interface Discovery {
  id: string;
  title: string;
  /** What to do, in plain words. */
  hint: string;
  /** Landmark the player can set a waypoint to. */
  site?: SiteId;
  /** Number of distinct things to collect; 1 for single events. */
  goal: number;
}

export const DISCOVERIES = [
  { id: 'summit', title: 'The Crown', hint: 'Stand on the highest point of the massif.', site: 'summit', goal: 1 },
  { id: 'lake', title: 'Glass Water', hint: 'Skim the surface of the ice lake.', site: 'lake', goal: 1 },
  { id: 'monolith', title: 'The Ring of Nine', hint: 'Step inside the monolith circle.', site: 'monolith', goal: 1 },
  { id: 'singularity', title: 'Event Horizon', hint: 'Fly into the dark heart above the monoliths.', site: 'monolith', goal: 1 },
  { id: 'ruins', title: 'What Floats', hint: 'Reach one of the floating ruins.', site: 'ruins', goal: 1 },
  { id: 'grove', title: 'Walking Light', hint: 'Walk, on foot, through the crystal grove.', site: 'grove', goal: 1 },
  { id: 'gate', title: 'Threshold', hint: 'Pass through the gate into another mountain.', site: 'gate', goal: 1 },
  { id: 'observer', title: 'Observer', hint: 'Look straight at all three wavefunctions until they collapse.', goal: 3 },
  { id: 'entangle', title: 'Spooky Action', hint: 'Tap a floating shard and watch its partner.', goal: 1 },
  { id: 'resonance', title: 'Resonance', hint: 'Ring twelve different crystals.', goal: 12 },
  { id: 'companion', title: 'Quiet Company', hint: 'Walk gently up to a crystal stag without startling it.', goal: 1 },
  { id: 'aurora', title: 'Ribbons', hint: 'At night, look up and watch the aurora for ten seconds.', goal: 1 },
  { id: 'mountains', title: 'Six Mountains', hint: 'Visit all six builds.', goal: 6 },
  { id: 'programme', title: 'Full Programme', hint: 'Listen to all ten pieces for half a minute each.', goal: 10 },
  { id: 'photo', title: 'Proof', hint: 'Take a photograph.', goal: 1 },
  { id: 'heights', title: 'Above the Weather', hint: 'Climb above 120 metres.', goal: 1 },
] as const satisfies readonly Discovery[];

export type DiscoveryId = (typeof DISCOVERIES)[number]['id'];

const IDS = new Set<string>(DISCOVERIES.map((d) => d.id));

export const isDiscoveryId = (v: unknown): v is DiscoveryId => typeof v === 'string' && IDS.has(v);

export const findDiscovery = (id: DiscoveryId): Discovery => DISCOVERIES.find((d) => d.id === id)!;

export interface JournalProgress {
  /** Discovery id to unlock time (ms since epoch). */
  unlocked: Partial<Record<DiscoveryId, number>>;
  /** Items gathered towards multi-part discoveries. */
  collected: Partial<Record<DiscoveryId, string[]>>;
}

export const emptyProgress = (): JournalProgress => ({ unlocked: {}, collected: {} });

export interface JournalChange {
  progress: JournalProgress;
  /** True only the first time the discovery completes. */
  unlockedNow: boolean;
  /** True if anything was recorded at all. */
  changed: boolean;
}

/** Records one item towards a discovery; unlocks it once `goal` distinct items exist. */
export function collect(progress: JournalProgress, id: DiscoveryId, item: string, now: number): JournalChange {
  const goal = findDiscovery(id).goal;
  const items = progress.collected[id] ?? [];
  if (progress.unlocked[id] !== undefined || items.includes(item)) {
    return { progress, unlockedNow: false, changed: false };
  }
  const nextItems = [...items, item];
  const done = nextItems.length >= goal;
  return {
    progress: {
      unlocked: done ? { ...progress.unlocked, [id]: now } : progress.unlocked,
      collected: goal > 1 ? { ...progress.collected, [id]: nextItems } : progress.collected,
    },
    unlockedNow: done,
    changed: true,
  };
}

export const countFor = (progress: JournalProgress, id: DiscoveryId): number =>
  progress.unlocked[id] !== undefined ? findDiscovery(id).goal : (progress.collected[id]?.length ?? 0);

/**
 * Combines progress from two devices. Order-independent and idempotent:
 * unlocks keep their earliest time and collections are unioned.
 */
export function mergeProgress(a: JournalProgress, b: JournalProgress): JournalProgress {
  const out = emptyProgress();
  for (const { id, goal } of DISCOVERIES) {
    const times = [a.unlocked[id], b.unlocked[id]].filter((t): t is number => t !== undefined);
    const items = [...new Set([...(a.collected[id] ?? []), ...(b.collected[id] ?? [])])].sort();
    if (items.length) out.collected[id] = items;
    if (times.length) out.unlocked[id] = Math.min(...times);
    else if (goal > 1 && items.length >= goal) out.unlocked[id] = 0;
  }
  return out;
}

/** Drops anything malformed from untrusted input. */
export function sanitizeProgress(input: unknown): JournalProgress {
  const out = emptyProgress();
  if (typeof input !== 'object' || input === null) return out;
  const { unlocked, collected } = input as { unlocked?: unknown; collected?: unknown };
  if (typeof unlocked === 'object' && unlocked !== null) {
    for (const [id, time] of Object.entries(unlocked)) {
      if (isDiscoveryId(id) && typeof time === 'number' && Number.isSafeInteger(time) && time >= 0) {
        out.unlocked[id] = time;
      }
    }
  }
  if (typeof collected === 'object' && collected !== null) {
    for (const [id, items] of Object.entries(collected)) {
      if (!isDiscoveryId(id) || !Array.isArray(items)) continue;
      const clean = items.filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40);
      if (clean.length) out.collected[id] = [...new Set(clean)].slice(0, 200);
    }
  }
  return out;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** What the game knows about the player this instant. */
export interface Observation {
  position: Vec3;
  walking: boolean;
  waterLevel: number;
  summit: Vec3;
  monolithGround: number;
  singularity: Vec3;
  ruins: readonly Vec3[];
  /** 0 = day, 1 = night. */
  night: number;
  aurora: number;
  /** Upward component of the view direction. */
  lookUp: number;
}

const horizontal = (a: Vec3, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Place-based discoveries whose condition holds right now. */
export function placesReached(o: Observation): DiscoveryId[] {
  const p = o.position;
  const out: DiscoveryId[] = [];
  if (horizontal(p, o.summit.x, o.summit.z) < 12 && p.y > o.summit.y - 4 && p.y < o.summit.y + 12) out.push('summit');
  if (horizontal(p, SITES.lake.x, SITES.lake.z) < SITES.lake.r && p.y - o.waterLevel < 2.5) out.push('lake');
  if (horizontal(p, SITES.monolith.x, SITES.monolith.z) < 18 && p.y < o.monolithGround + 18) out.push('monolith');
  if (distance(p, o.singularity) < 6) out.push('singularity');
  if (o.ruins.some((r) => distance(p, r) < 14)) out.push('ruins');
  if (o.walking && horizontal(p, SITES.grove.x, SITES.grove.z) < 40) out.push('grove');
  if (p.y > 120) out.push('heights');
  return out;
}

export const isWatchingAurora = (o: Observation): boolean => o.night > 0.7 && o.aurora > 0.4 && o.lookUp > 0.25;
