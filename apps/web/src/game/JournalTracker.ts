import {
  collect,
  findDiscovery,
  isWatchingAurora,
  mergeProgress,
  placesReached,
  type Discovery,
  type DiscoveryId,
  type JournalProgress,
  type Observation,
} from '@cmr/core';

const AURORA_SECONDS = 10;
const LISTEN_SECONDS = 30;

export interface JournalEvents {
  unlocked: (discovery: Discovery) => void;
  /** Any recorded progress, for saving and syncing. */
  changed: () => void;
}

/** Turns what happens in the world into journal progress. */
export class JournalTracker {
  private auroraSeconds = 0;
  private readonly heard = new Map<string, number>();
  private readonly read: () => JournalProgress;
  private readonly write: (progress: JournalProgress) => void;
  private readonly events: JournalEvents;

  constructor(read: () => JournalProgress, write: (p: JournalProgress) => void, events: JournalEvents) {
    this.read = read;
    this.write = write;
    this.events = events;
  }

  record(id: DiscoveryId, item = 'done'): void {
    const change = collect(this.read(), id, item, Date.now());
    if (!change.changed) return;
    this.write(change.progress);
    this.events.changed();
    if (change.unlockedNow) this.events.unlocked(findDiscovery(id));
  }

  observe(dt: number, observation: Observation): void {
    for (const id of placesReached(observation)) this.record(id);
    this.auroraSeconds = isWatchingAurora(observation) ? this.auroraSeconds + dt : Math.max(0, this.auroraSeconds - dt);
    if (this.auroraSeconds >= AURORA_SECONDS) this.record('aurora');
  }

  listen(dt: number, songId: string): void {
    const total = (this.heard.get(songId) ?? 0) + dt;
    this.heard.set(songId, total);
    if (total >= LISTEN_SECONDS) this.record('programme', songId);
  }

  /** Folds in progress from the server without losing anything local. */
  merge(remote: JournalProgress): void {
    this.write(mergeProgress(this.read(), remote));
  }
}
