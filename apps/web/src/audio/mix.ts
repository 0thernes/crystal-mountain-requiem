import {
  CHANNELS,
  clamp,
  DEFAULT_PERFORMANCE,
  MELODY_VOICES,
  CHORD_VOICES,
  type ChannelId,
  type PerformanceOptions,
} from '@cmr/core';

export const MASTER_CONTROLS = {
  volume: { label: 'Master', min: -30, max: 6, step: 0.5, value: -4, unit: 'dB' },
  low: { label: 'EQ low', min: -12, max: 12, step: 0.5, value: 0, unit: 'dB' },
  mid: { label: 'EQ mid', min: -12, max: 12, step: 0.5, value: 0, unit: 'dB' },
  high: { label: 'EQ high', min: -12, max: 12, step: 0.5, value: 0, unit: 'dB' },
  warmth: { label: 'Warmth', min: 2000, max: 16000, step: 100, value: 14000, unit: 'Hz' },
  reverb: { label: 'Reverb', min: 0, max: 1, step: 0.01, value: 0.42, unit: '%' },
  decay: { label: 'Hall size', min: 1, max: 14, step: 0.5, value: 7.5, unit: 's' },
  delay: { label: 'Delay', min: 0, max: 0.5, step: 0.01, value: 0.11, unit: '%' },
  feedback: { label: 'Echoes', min: 0, max: 0.65, step: 0.01, value: 0.22, unit: '%' },
  glue: { label: 'Glue', min: -40, max: 0, step: 1, value: -16, unit: 'dB' },
  width: { label: 'Stereo width', min: 0, max: 1, step: 0.01, value: 0.62, unit: '%' },
} as const;

export type MasterKey = keyof typeof MASTER_CONTROLS;

export const AMBIENCE_KEYS = [
  'wind',
  'water',
  'chimes',
  'birds',
  'aurora',
  'drone',
  'rain',
  'jelly',
  'portal',
  'whoosh',
] as const;
export type AmbienceKey = (typeof AMBIENCE_KEYS)[number];

export interface ChannelSetting {
  volume: number;
  mute: boolean;
  solo: boolean;
}

export interface MixSettings {
  channels: Record<ChannelId, ChannelSetting>;
  master: Record<MasterKey, number>;
  tempo: number;
  transpose: number;
  /** Repeat the current piece; otherwise continue through the programme. */
  loop: boolean;
  performance: PerformanceOptions;
  ambienceLevel: number;
  ambience: Record<AmbienceKey, boolean>;
}

export function defaultMix(): MixSettings {
  return {
    channels: Object.fromEntries(
      CHANNELS.map((c) => [c.id, { volume: c.volume, mute: false, solo: false }]),
    ) as MixSettings['channels'],
    master: Object.fromEntries(Object.entries(MASTER_CONTROLS).map(([k, c]) => [k, c.value])) as MixSettings['master'],
    tempo: 1,
    transpose: 0,
    loop: true,
    performance: { ...DEFAULT_PERFORMANCE },
    ambienceLevel: 1,
    ambience: Object.fromEntries(AMBIENCE_KEYS.map((k) => [k, true])) as MixSettings['ambience'],
  };
}

const num = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const obj = (v: unknown) => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});

/** Restores a saved mix, ignoring anything out of range or unknown. */
export function sanitizeMix(input: unknown): MixSettings {
  const out = defaultMix();
  const src = obj(input);
  const channels = obj(src.channels);
  for (const c of CHANNELS) {
    const s = obj(channels[c.id]);
    out.channels[c.id] = { volume: num(s.volume, -40, 6, c.volume), mute: bool(s.mute, false), solo: bool(s.solo, false) };
  }
  const master = obj(src.master);
  for (const [k, spec] of Object.entries(MASTER_CONTROLS)) {
    out.master[k as MasterKey] = num(master[k], spec.min, spec.max, spec.value);
  }
  out.tempo = num(src.tempo, 0.6, 1.5, 1);
  out.transpose = Math.round(num(src.transpose, -7, 7, 0));
  out.loop = bool(src.loop, true);
  const perf = obj(src.performance);
  const voice = <T extends string>(v: unknown, list: ReadonlyArray<readonly [T, string]>): T | null =>
    list.find(([id]) => id === v)?.[0] ?? null;
  out.performance = {
    variation: Math.round(num(perf.variation, 0, 99999, 1)),
    expression: num(perf.expression, 0, 1, 0.8),
    humanize: num(perf.humanize, 0, 1, 0.5),
    melodyVoice: voice(perf.melodyVoice, MELODY_VOICES),
    chordVoice: voice(perf.chordVoice, CHORD_VOICES),
  };
  out.ambienceLevel = num(src.ambienceLevel, 0, 1.5, 1);
  const ambience = obj(src.ambience);
  for (const k of AMBIENCE_KEYS) out.ambience[k] = bool(ambience[k], true);
  return out;
}
