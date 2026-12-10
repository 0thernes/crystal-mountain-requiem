import { clamp } from './math.ts';

/**
 * The adjustable state of a world. This table is the single source of truth for slider ranges,
 * preset values, share-code validation and server-side validation.
 */
export const PARAM_SPECS = {
  seed: { label: 'Terrain seed', min: 0, max: 99999, step: 1 },
  time: { label: 'Time of day', min: 0, max: 1, step: 0.001 },
  daySpeed: { label: 'Day cycle', min: 0, max: 3, step: 0.05 },
  fog: { label: 'Mist density', min: 0.001, max: 0.014, step: 0.0002 },
  aurora: { label: 'Aurora', min: 0, max: 1.5, step: 0.01 },
  wind: { label: 'Wind', min: 0, max: 1.5, step: 0.01 },
  rain: { label: 'Rain', min: 0, max: 1, step: 0.01 },
  glitch: { label: 'Decoherence', min: 0, max: 1, step: 0.01 },
  water: { label: 'Water level', min: 2, max: 22, step: 0.1 },
  vein: { label: 'Crystal veins', min: 0, max: 2.5, step: 0.01 },
  ley: { label: 'Ley lines', min: 0, max: 2, step: 0.01 },
  mist: { label: 'Valley glow', min: 0, max: 2, step: 0.01 },
  relief: { label: 'Micro relief', min: 0, max: 2.5, step: 0.01 },
  flora: { label: 'Plant life', min: 0.2, max: 1.4, step: 0.05 },
  fauna: { label: 'Creatures', min: 0.2, max: 1.4, step: 0.05 },
} as const;

export type ParamKey = keyof typeof PARAM_SPECS;

export type WorldParams = Record<ParamKey, number>;

export const PARAM_KEYS = Object.keys(PARAM_SPECS) as ParamKey[];

/** Parameters that take full effect on a rebuild. Water moves at once; what grows on the shore does not. */
export const REBUILD_KEYS: ReadonlySet<ParamKey> = new Set(['seed', 'water', 'flora', 'fauna']);

export const DEFAULT_PARAMS: WorldParams = {
  seed: 7,
  time: 0.8,
  daySpeed: 0.4,
  fog: 0.0042,
  aurora: 0.45,
  wind: 0.45,
  rain: 0,
  glitch: 0,
  water: 6,
  vein: 1,
  ley: 1,
  mist: 1,
  relief: 1,
  flora: 1,
  fauna: 1,
};

/** Clamps every known parameter into range and fills anything missing from `base`. */
export function sanitizeParams(input: unknown, base: WorldParams = DEFAULT_PARAMS): WorldParams {
  const source = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  const out = { ...base };
  for (const key of PARAM_KEYS) {
    const v = source[key];
    if (typeof v === 'number' && Number.isFinite(v)) {
      const { min, max } = PARAM_SPECS[key];
      out[key] = key === 'seed' ? Math.round(clamp(v, min, max)) : clamp(v, min, max);
    }
  }
  return out;
}
