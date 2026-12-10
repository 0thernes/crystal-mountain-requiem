import { describe, expect, it } from 'vitest';
import { AdaptiveQuality, type QualityChange, type TierIndex } from '../src/engine/quality.ts';

function start(tier: TierIndex) {
  const quality = new AdaptiveQuality(tier);
  let setting: QualityChange = { tier, scale: 1 };
  /** Feeds `seconds` of frames at `fps` and returns the setting in force afterwards. */
  const run = (fps: number, seconds: number): QualityChange => {
    for (let i = 0; i < seconds * fps; i++) setting = quality.sample(1 / fps) ?? setting;
    return setting;
  };
  return run;
}

describe('adaptive quality', () => {
  it('leaves a 30 fps battery cap alone', () => {
    expect(start(1)(30, 120)).toEqual({ tier: 1, scale: 1 });
  });

  it('wins back a tier lost to a passing slowdown on a 60 Hz screen', () => {
    const run = start(1);
    expect(run(20, 10).tier).toBeGreaterThan(1);
    expect(run(60, 180)).toEqual({ tier: 1, scale: 1 });
  });

  it('climbs past the chosen tier only when there is speed to spare', () => {
    expect(start(2)(60, 180).tier).toBe(2);
    expect(start(2)(144, 60).tier).toBeLessThan(2);
  });

  it.each([20, 40])('gives up on a retried tier that only manages %i fps, for good', (fps) => {
    const run = start(1);
    run(20, 10);
    let waited = 0;
    while (run(60, 2.5).tier !== 1) expect((waited += 2.5)).toBeLessThan(120);
    expect(run(fps, 10).tier).toBeGreaterThan(1);
    expect(run(60, 300).tier).toBeGreaterThan(1);
  });
});
