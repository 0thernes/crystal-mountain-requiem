import { describe, expect, it } from 'vitest';
import { cleanText, decodeBuild, encodeBuild, PARAM_SPECS, PRESETS, sanitizeParams } from '../src/index.ts';

describe('share codes', () => {
  it('round-trips every preset', () => {
    for (const preset of PRESETS) {
      const build = { presetId: preset.id, name: preset.name, params: preset.params };
      const decoded = decodeBuild(encodeBuild(build));
      expect(decoded.presetId).toBe(preset.id);
      expect(decoded.name).toBe(preset.name);
      for (const [k, v] of Object.entries(preset.params)) {
        expect(decoded.params[k as keyof typeof decoded.params]).toBeCloseTo(v, 4);
      }
    }
  });

  it('keeps unicode names', () => {
    const code = encodeBuild({ presetId: 'void', name: 'Évening ♯ glass', params: PRESETS[1]!.params });
    expect(decodeBuild(`  ${code}\n`).name).toBe('Évening ♯ glass');
  });

  it('rejects junk with a readable message', () => {
    expect(() => decodeBuild('hello')).toThrow(/share code/);
    expect(() => decodeBuild('CMR1.%%%')).toThrow(/damaged/);
    expect(() => decodeBuild(`CMR1.${btoa('{"a":1}')}`)).toThrow(/damaged/);
  });

  it('clamps out-of-range parameters', () => {
    const params = sanitizeParams({ water: 1e9, fog: -1, seed: 12.7, wind: Number.NaN });
    expect(params.water).toBe(PARAM_SPECS.water.max);
    expect(params.fog).toBe(PARAM_SPECS.fog.min);
    expect(params.seed).toBe(13);
    expect(params.wind).toBeGreaterThan(0);
  });

  it('strips control and direction-override characters from names', () => {
    expect(cleanText('  a\u0000b‮c  ', 40)).toBe('abc');
    expect(cleanText(42, 40)).toBe('');
  });

  it('never cuts a character in half at the length limit', () => {
    expect(cleanText('ab🏔c', 3)).toBe('ab🏔');
  });
});
