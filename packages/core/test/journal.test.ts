import { describe, expect, it } from 'vitest';
import {
  collect,
  countFor,
  DISCOVERIES,
  emptyProgress,
  mergeProgress,
  placesReached,
  sanitizeProgress,
  SITES,
  type Observation,
} from '../src/index.ts';

const baseObservation: Observation = {
  position: { x: 150, y: 20, z: 150 },
  walking: false,
  waterLevel: 6,
  summit: { x: 3, y: 60, z: -2 },
  monolithGround: 10,
  singularity: { x: SITES.monolith.x, y: 20, z: SITES.monolith.z },
  ruins: [{ x: SITES.ruins.x, y: 50, z: SITES.ruins.z }],
  night: 0,
  aurora: 0,
  lookUp: 0,
};

describe('journal', () => {
  it('unlocks multi-part discoveries only after enough distinct items', () => {
    let progress = emptyProgress();
    let unlocked = 0;
    for (const item of ['2p', '2p', '3d', '3dxz']) {
      const change = collect(progress, 'observer', item, 1000);
      progress = change.progress;
      if (change.unlockedNow) unlocked++;
    }
    expect(unlocked).toBe(1);
    expect(countFor(progress, 'observer')).toBe(3);
    expect(collect(progress, 'observer', 'again', 2000).changed).toBe(false);
  });

  it('merges commutatively and idempotently, keeping the earliest unlock', () => {
    const a = collect(emptyProgress(), 'photo', 'x', 500).progress;
    let b = collect(emptyProgress(), 'photo', 'y', 300).progress;
    b = collect(b, 'resonance', 'c1', 10).progress;
    const ab = mergeProgress(a, b);
    expect(ab).toEqual(mergeProgress(b, a));
    expect(mergeProgress(ab, ab)).toEqual(ab);
    expect(ab.unlocked.photo).toBe(300);
    expect(ab.collected.resonance).toEqual(['c1']);
  });

  it('completes a discovery when two devices together reach the goal', () => {
    let a = emptyProgress();
    let b = emptyProgress();
    for (const id of ['a', 'b']) a = collect(a, 'observer', id, 1).progress;
    b = collect(b, 'observer', 'c', 1).progress;
    expect(mergeProgress(a, b).unlocked.observer).toBeDefined();
  });

  it('drops malformed input', () => {
    const clean = sanitizeProgress({
      unlocked: { photo: 5, nope: 1, gate: -4, lake: 'yes' },
      collected: { resonance: ['ok', 3, 'x'.repeat(99)], bogus: ['a'] },
    });
    expect(clean).toEqual({ unlocked: { photo: 5 }, collected: { resonance: ['ok'] } });
    expect(sanitizeProgress(null)).toEqual(emptyProgress());
  });

  it('detects places from the observation', () => {
    expect(placesReached(baseObservation)).toEqual([]);
    expect(placesReached({ ...baseObservation, position: { x: 3, y: 62, z: -2 } })).toContain('summit');
    expect(placesReached({ ...baseObservation, position: { x: SITES.lake.x, y: 7, z: SITES.lake.z } })).toContain('lake');
    expect(placesReached({ ...baseObservation, position: { x: 0, y: 130, z: 100 } })).toContain('heights');
    const grove = { ...baseObservation, position: { x: SITES.grove.x, y: 20, z: SITES.grove.z } };
    expect(placesReached(grove)).not.toContain('grove');
    expect(placesReached({ ...grove, walking: true })).toContain('grove');
  });

  it('gives every discovery a title and a hint', () => {
    for (const d of DISCOVERIES) {
      expect(d.title.length).toBeGreaterThan(0);
      expect(d.hint.length).toBeGreaterThan(10);
      expect(d.goal).toBeGreaterThan(0);
    }
  });
});
