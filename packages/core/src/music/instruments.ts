/** Mixer channels with their default fader level in dB. */
export const CHANNELS = [
  { id: 'strings', name: 'Strings', volume: -6 },
  { id: 'piano', name: 'Piano', volume: -8 },
  { id: 'winds', name: 'Winds', volume: -8 },
  { id: 'brass', name: 'Brass', volume: -9 },
  { id: 'harp', name: 'Harp and bells', volume: -9 },
  { id: 'choir', name: 'Choir and organ', volume: -9 },
  { id: 'perc', name: 'Percussion', volume: -7 },
  { id: 'bass', name: 'Bass', volume: -6 },
  { id: 'amb', name: 'Ambience', volume: -8 },
] as const;

export type ChannelId = (typeof CHANNELS)[number]['id'];

export type InstrumentId =
  | 'strings' | 'cellos' | 'pad' | 'piano' | 'oboe' | 'duduk' | 'flute' | 'horns'
  | 'harp' | 'bells' | 'choir' | 'organ' | 'timp' | 'roll' | 'wash' | 'bass';

/** Unpitched instruments are scheduled without a note. */
export const UNPITCHED: ReadonlySet<InstrumentId> = new Set(['roll', 'wash']);

/** Instruments that can only sound one note at a time and need strictly increasing start times. */
export const MONOPHONIC: ReadonlySet<InstrumentId> = new Set(['oboe', 'duduk', 'flute', 'timp', 'roll', 'wash', 'bass']);

export const MELODY_VOICES: ReadonlyArray<readonly [InstrumentId, string]> = [
  ['oboe', 'Oboe'], ['duduk', 'Duduk'], ['flute', 'Flute'], ['horns', 'Horns'],
  ['piano', 'Piano'], ['bells', 'Celesta'], ['strings', 'Violins'], ['harp', 'Harp'],
];

export const CHORD_VOICES: ReadonlyArray<readonly [InstrumentId, string]> = [
  ['strings', 'Strings'], ['choir', 'Choir'], ['organ', 'Organ'],
  ['piano', 'Piano'], ['harp', 'Harp'], ['pad', 'Glass pad'],
];
