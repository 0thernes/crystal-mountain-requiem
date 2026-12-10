import { DEFAULT_PARAMS, type WorldParams } from './params.ts';

export interface Preset {
  id: string;
  name: string;
  description: string;
  /** Index into SONGS played when this build is entered with music on. */
  track: number;
  params: WorldParams;
}

const preset = (id: string, name: string, track: number, description: string, p: Partial<WorldParams>): Preset => ({
  id,
  name,
  track,
  description,
  params: { ...DEFAULT_PARAMS, ...p },
});

export const PRESETS: readonly Preset[] = [
  preset('sombre', 'Sombre Dawn', 1, 'Pre-dawn gold on silver snow, heavy valley mist.', {
    seed: 1101,
    time: 0.235,
    fog: 0.006,
    aurora: 0.18,
    wind: 0.65,
    water: 7,
    vein: 0.7,
  }),
  preset('void', 'Void Dusk', 0, 'The original crystal void at last light. Purple ridges, gold horizon.', {
    seed: 7,
    time: 0.8,
    fog: 0.0042,
    aurora: 0.45,
    wind: 0.45,
    water: 6,
    flora: 0.9,
  }),
  preset('aurora', 'Aurora Night', 2, 'Deep night. Ribbons of blue and violet light over glowing groves.', {
    seed: 3303,
    time: 0.03,
    fog: 0.0034,
    aurora: 1,
    wind: 0.5,
    water: 6.5,
    flora: 1.25,
    fauna: 1.1,
    vein: 1.3,
    daySpeed: 0.15,
  }),
  preset('tzimtzum', 'Tzimtzum', 4, 'Contraction. A near-black void with crystal light along the ley lines.', {
    seed: 99,
    time: 0.93,
    fog: 0.0095,
    aurora: 0.06,
    wind: 0.2,
    water: 5.5,
    flora: 0.35,
    fauna: 0.35,
    vein: 1.8,
    daySpeed: 0,
  }),
  preset('glass', 'Glass Sea', 8, 'The waters rise: a drowned valley, ruins reflected in still glass.', {
    seed: 4242,
    time: 0.32,
    fog: 0.0046,
    aurora: 0.3,
    wind: 0.3,
    rain: 0.15,
    water: 15.5,
    flora: 0.8,
    vein: 0.8,
  }),
  preset('decoherence', 'Decoherence Storm', 3, 'Reality quantizing into coloured noise. Rain, glitch and aurora.', {
    seed: 1408,
    time: 0.77,
    fog: 0.0062,
    aurora: 0.65,
    wind: 0.9,
    rain: 0.7,
    glitch: 0.6,
    water: 6.5,
    flora: 0.9,
    fauna: 0.9,
    vein: 1.4,
    daySpeed: 0.8,
  }),
];

export const DEFAULT_PRESET = PRESETS[1]!;

export const findPreset = (id: string): Preset | undefined => PRESETS.find((p) => p.id === id);
