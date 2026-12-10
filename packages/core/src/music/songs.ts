import type { InstrumentId } from './instruments.ts';

export interface Arpeggio {
  inst: InstrumentId;
  pattern: number[];
  /** Note spacing in beats. */
  div: number;
  vel: number;
  oct?: number;
}

export interface Line {
  inst: InstrumentId;
  vel: number;
  line: string;
  oct?: number;
}

export type BassMode = 'sustain' | 'pulse' | 'heart' | 'walk' | `pedal:${string}`;

export interface Section {
  bars: number;
  /** [chord symbol, length in beats] */
  chords: Array<[string, number]>;
  pads?: Partial<Record<InstrumentId, number>>;
  bass?: BassMode;
  arp?: Arpeggio;
  arp2?: Arpeggio;
  melody?: Line;
  counter?: Line;
  perc?: 'sparse' | 'heart' | 'march' | 'climax';
  /** Clockwork celesta ticks on every beat. */
  ticks?: boolean;
  /** Endlessly rising Shepard-Risset string line. */
  shepard?: boolean;
  /** Dynamic at the start and end of the section, 0..1. */
  dyn: [number, number];
}

export interface Song {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
  /** Tonic pitch class, used for chimes and the Shepard line. */
  root: number;
  scale: number[];
  sections: Section[];
}

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** The ten pieces. Every section is eight bars of 4/4 (32 beats). */
export const SONGS: readonly Song[] = [
  { id: 'void', title: 'Crystal Void', subtitle: 'The original theme, D aeolian', bpm: 58, root: 2, scale: MINOR, sections: [
    { bars: 8, chords: [['Dm', 4], ['Bb', 4], ['Gm', 4], ['A', 4], ['F', 4], ['Cm', 4], ['Bb', 4], ['Am', 4]], pads: { strings: 0.5 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 1, 2, 1], div: 1, vel: 0.35 }, dyn: [0.35, 0.55] },
    { bars: 8, chords: [['Dm', 4], ['Bb', 4], ['Gm', 4], ['A', 4], ['F', 4], ['Cm', 4], ['Bb', 4], ['Am', 4]], pads: { strings: 0.6, cellos: 0.5 }, bass: 'sustain', arp: { inst: 'bells', pattern: [2, 3], div: 2, vel: 0.3 },
      melody: { inst: 'oboe', vel: 0.8, line: 'D5:1 F5:1 A5:1 G5:1 | F5:1 E5:1 D5:1 C5:1 | Bb4:1 D5:1 F5:1 E5:1 | D5:1 C5:1 Bb4:1 A4:1 | G4:1 Bb4:1 D5:1 C5:1 | Bb4:1 A4:1 G4:1 F4:1 | A4:1 C5:1 E5:1 D5:1 | C5:1 Bb4:1 A4:1 G4:1' }, dyn: [0.55, 0.75] },
    { bars: 8, chords: [['Dm', 4], ['Bb', 4], ['Gm', 4], ['A', 4], ['F', 4], ['Cm', 4], ['Bb', 4], ['Am', 4]], pads: { strings: 0.8, choir: 0.5, cellos: 0.6 }, bass: 'sustain', perc: 'sparse',
      melody: { inst: 'flute', vel: 0.85, line: 'D5:1 F5:1 A5:1 G5:1 | F5:1 E5:1 D5:1 C5:1 | Bb4:1 D5:1 F5:1 E5:1 | D5:1 C5:1 Bb4:1 A4:1 | G4:1 Bb4:1 D5:1 C5:1 | Bb4:1 A4:1 G4:1 F4:1 | A4:1 C5:1 E5:1 D5:1 | C5:1 Bb4:1 A4:1 G4:1', oct: 1 },
      counter: { inst: 'horns', vel: 0.55, line: 'A4:2 D5:2 | F5:2 D5:2 | Bb4:2 D5:2 | C#5:2 E5:2 | A4:2 C5:2 | G4:2 Eb5:2 | F5:2 D5:2 | E5:2 C#5:2' }, dyn: [0.75, 1] },
    { bars: 8, chords: [['Dm', 8], ['Bb', 8], ['Gm', 8], ['A', 8]], pads: { strings: 0.45 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 2, 1, 3], div: 0.5, vel: 0.3 },
      melody: { inst: 'piano', vel: 0.7, line: 'A5:3 G5:1 | F5:2 D5:2 | F5:3 E5:1 | D5:4 | Bb4:2 D5:2 | G5:3 F5:1 | E5:2 C#5:2 | A4:4' }, dyn: [0.6, 0.35] },
  ] },
  { id: 'ash', title: 'House of Ash and Salt', subtitle: 'Lament for oboe and piano, A minor', bpm: 54, root: 9, scale: MINOR, sections: [
    { bars: 8, chords: [['Am', 4], ['Am/G', 4], ['Fmaj7', 4], ['E', 4], ['Am', 4], ['Dm', 4], ['F', 4], ['E', 4]], pads: { cellos: 0.4 }, bass: 'sustain', arp: { inst: 'piano', pattern: [0, 2, 3, 2], div: 0.5, vel: 0.45 }, dyn: [0.4, 0.5] },
    { bars: 8, chords: [['Am', 4], ['Am/G', 4], ['Fmaj7', 4], ['E', 4], ['Am', 4], ['Dm', 4], ['F', 4], ['E', 4]], pads: { strings: 0.5, cellos: 0.5 }, bass: 'sustain', arp: { inst: 'piano', pattern: [0, 2, 3, 2], div: 0.5, vel: 0.45 },
      melody: { inst: 'oboe', vel: 0.85, line: 'E5:2 D5:1 C5:1 | B4:3 R:1 | C5:1 D5:1 E5:2 | B4:2 G#4:2 | A4:2 C5:1 E5:1 | F5:2 E5:1 D5:1 | C5:3 B4:1 | B4:4' }, dyn: [0.5, 0.7] },
    { bars: 8, chords: [['C', 4], ['G/B', 4], ['Am', 4], ['E', 4], ['F', 4], ['Dm', 4], ['E', 4], ['Am', 4]], pads: { strings: 0.75, choir: 0.4, cellos: 0.6 }, bass: 'sustain', perc: 'sparse', arp: { inst: 'piano', pattern: [0, 2, 3, 2], div: 0.5, vel: 0.45 },
      melody: { inst: 'oboe', vel: 0.9, line: 'G5:2 E5:1 D5:1 | D5:3 C5:1 | C5:1 B4:1 A4:2 | B4:4 | A4:2 C5:2 | F5:2 D5:2 | E5:3 D5:1 | A4:4' },
      counter: { inst: 'duduk', vel: 0.6, line: 'C4:4 | B3:4 | C4:2 E4:2 | E4:2 D4:2 | C4:4 | A3:2 B3:2 | G#3:4 | A3:4' }, dyn: [0.7, 0.95] },
    { bars: 8, chords: [['Am', 8], ['F', 8], ['Dm', 8], ['E', 8]], pads: { strings: 0.4 }, bass: 'sustain',
      melody: { inst: 'piano', vel: 0.75, line: 'E5:6 R:2 | C5:4 A4:4 | D5:6 R:2 | B4:8' }, dyn: [0.6, 0.3] },
  ] },
  { id: 'thin', title: 'Thin Light Over Water', subtitle: 'Pastoral for flute and strings, E♭ major', bpm: 50, root: 3, scale: MAJOR, sections: [
    { bars: 8, chords: [['Ebmaj7', 8], ['Bb/D', 8], ['Cm7', 8], ['Abmaj7', 8]], pads: { strings: 0.4 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 1, 2, 3, 2, 1], div: 1, vel: 0.35 }, dyn: [0.3, 0.45] },
    { bars: 8, chords: [['Fm7', 8], ['Bbsus4', 4], ['Bb', 4], ['Eb', 8], ['Ab/C', 8]], pads: { strings: 0.55, cellos: 0.4 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 1, 2, 3, 2, 1], div: 1, vel: 0.35 },
      melody: { inst: 'flute', vel: 0.8, line: 'G5:3 Ab5:1 | Bb5:4 | G5:2 F5:1 Eb5:1 | F5:4 | Eb5:2 D5:2 | C5:3 Bb4:1 | Bb4:4 | R:4' }, dyn: [0.45, 0.6] },
    { bars: 8, chords: [['Cm', 8], ['Ab', 8], ['Eb/G', 8], ['Bbsus4', 8]], pads: { strings: 0.8, choir: 0.5, cellos: 0.6 }, bass: 'sustain', perc: 'sparse',
      melody: { inst: 'flute', vel: 0.9, line: 'Eb5:2 F5:1 G5:1 | Ab5:3 G5:1 | F5:2 Eb5:2 | D5:4 | Eb5:2 G5:2 | Bb5:3 Ab5:1 | G5:4 | R:4' },
      counter: { inst: 'horns', vel: 0.5, line: 'C4:4 | Eb4:4 | Ab3:4 | C4:4 | Bb3:4 | G3:4 | F3:4 | Bb3:4' }, dyn: [0.6, 0.95] },
    { bars: 8, chords: [['Ebmaj7', 8], ['Ab/C', 8], ['Bbsus4', 8], ['Eb', 8]], pads: { strings: 0.6, choir: 0.35 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 1, 2, 3, 2, 1], div: 1, vel: 0.3 },
      melody: { inst: 'oboe', vel: 0.75, line: 'Bb5:4 | G5:2 F5:2 | Eb5:4 | R:4 | Ab5:2 G5:2 | F5:3 Eb5:1 | Eb5:8' }, dyn: [0.9, 0.4] },
  ] },
  { id: 'tesseract', title: 'Tesseract Hours', subtitle: 'Organ, clockwork celesta and rising strings, D minor', bpm: 60, root: 2, scale: MINOR, sections: [
    { bars: 8, chords: [['Dmadd9', 8], ['A/C#', 8], ['Bbmaj7', 8], ['Asus4', 8]], pads: { organ: 0.5 }, bass: 'pedal:D2', ticks: true, dyn: [0.35, 0.5] },
    { bars: 8, chords: [['Dm', 8], ['F/C', 8], ['Bb', 8], ['Asus4', 4], ['A', 4]], pads: { organ: 0.55, strings: 0.3 }, bass: 'pedal:D2', ticks: true, shepard: true, dyn: [0.5, 0.65] },
    { bars: 8, chords: [['Dmadd9', 8], ['A/C#', 8], ['Bbmaj7', 8], ['Asus4', 8]], pads: { organ: 0.6, strings: 0.45 }, bass: 'pedal:D2', ticks: true, shepard: true, perc: 'heart', arp: { inst: 'piano', pattern: [0, 1, 2, 3], div: 0.5, vel: 0.4 },
      melody: { inst: 'horns', vel: 0.65, line: 'D4:8 | F4:4 E4:4 | D4:8 | A4:8' }, dyn: [0.65, 0.85] },
    { bars: 8, chords: [['Dm', 8], ['F/C', 8], ['Bb', 8], ['A', 8]], pads: { organ: 0.7, strings: 0.6, choir: 0.4 }, bass: 'pedal:D2', ticks: true, shepard: true, perc: 'climax', arp: { inst: 'piano', pattern: [0, 1, 2, 3], div: 0.5, vel: 0.45 },
      melody: { inst: 'horns', vel: 0.8, line: 'Bb4:4 A4:4 | G4:4 F4:4 | E4:8 | D4:8' }, dyn: [0.85, 1] },
  ] },
  { id: 'tzimtzum', title: 'Tzimtzum', subtitle: 'Contraction: sparse piano over a sub-drone, G♯ minor', bpm: 44, root: 8, scale: MINOR, sections: [
    { bars: 8, chords: [['G#m', 16], ['E', 16]], pads: { pad: 0.35 }, bass: 'pedal:G#1', melody: { inst: 'piano', vel: 0.7, line: 'D#5:6 R:2 | B4:4 C#5:4 | G#4:8 | R:8' }, dyn: [0.3, 0.4] },
    { bars: 8, chords: [['C#m', 16], ['D#sus4', 16]], pads: { pad: 0.4 }, bass: 'pedal:G#1', melody: { inst: 'piano', vel: 0.7, line: 'E5:4 D#5:4 | C#5:6 R:2 | F#4:4 G#4:4 | A#4:8' }, counter: { inst: 'cellos', vel: 0.45, line: 'C#3:8 | G#2:8 | D#3:8 | A#2:8' }, dyn: [0.4, 0.5] },
    { bars: 8, chords: [['G#m', 16], ['B', 16]], pads: { strings: 0.3, pad: 0.4 }, bass: 'pedal:G#1', melody: { inst: 'piano', vel: 0.75, line: 'B4:2 D#5:2 F#5:4 | E5:4 D#5:4 | B4:8 | R:8' }, counter: { inst: 'cellos', vel: 0.5, line: 'G#2:8 | B2:8 | D#3:8 | F#3:8' }, dyn: [0.5, 0.6] },
    { bars: 8, chords: [['F#add9', 16], ['G#m', 16]], pads: { strings: 0.25, pad: 0.35 }, bass: 'pedal:G#1', melody: { inst: 'piano', vel: 0.65, line: 'C#5:6 R:2 | A#4:4 G#4:4 | F#4:8 | G#4:8' }, counter: { inst: 'cellos', vel: 0.4, line: 'F#2:16 | G#2:16' }, dyn: [0.5, 0.3] },
  ] },
  { id: 'glass', title: 'Anxious Heart of Glass', subtitle: 'Hollow bells and harp, E minor', bpm: 62, root: 4, scale: MINOR, sections: [
    { bars: 8, chords: [['Em', 4], ['Cmaj7', 4], ['Am7', 4], ['B7', 4], ['Em', 4], ['D', 4], ['C', 4], ['B7', 4]], pads: { cellos: 0.35 }, bass: 'pulse', arp: { inst: 'bells', pattern: [0, 2, 1, 3], div: 0.5, vel: 0.4 }, dyn: [0.4, 0.5] },
    { bars: 8, chords: [['Em', 4], ['Cmaj7', 4], ['Am7', 4], ['B7', 4], ['Em', 4], ['D', 4], ['C', 4], ['B7', 4]], pads: { strings: 0.4 }, bass: 'pulse', arp: { inst: 'bells', pattern: [0, 2, 1, 3], div: 0.5, vel: 0.4 }, arp2: { inst: 'harp', pattern: [0, 1, 2], div: 1, vel: 0.35 },
      melody: { inst: 'flute', vel: 0.8, line: 'B4:1 E5:1 G5:2 | F#5:1 E5:1 D5:2 | C5:2 B4:2 | B4:4 | E5:1 G5:1 B5:2 | A5:1 G5:1 F#5:2 | G5:2 F#5:2 | E5:4' }, dyn: [0.5, 0.7] },
    { bars: 8, chords: [['Em', 4], ['G', 4], ['Am', 4], ['B7', 4], ['Em', 4], ['C', 4], ['B7', 4], ['Em', 4]], pads: { strings: 0.65, choir: 0.35 }, bass: 'pulse', perc: 'sparse', arp: { inst: 'bells', pattern: [0, 2, 1, 3], div: 0.5, vel: 0.4 },
      melody: { inst: 'oboe', vel: 0.85, line: 'G5:2 F#5:1 E5:1 | D5:3 B4:1 | C5:2 E5:2 | D#5:4 | E5:2 G5:1 B5:1 | A5:3 G5:1 | F#5:2 D#5:2 | E5:4' }, dyn: [0.7, 0.9] },
    { bars: 8, chords: [['Em', 8], ['Cmaj7', 8], ['Am7', 8], ['B7', 8]], pads: { strings: 0.4 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 1, 2, 3, 2, 1], div: 0.5, vel: 0.3 },
      melody: { inst: 'bells', vel: 0.6, line: 'B5:4 | G5:4 | E5:4 | R:4 | C6:4 | A5:4 | F#5:4 | R:4' }, dyn: [0.6, 0.35] },
  ] },
  { id: 'tree', title: 'Tree of Light', subtitle: 'Harp, choir and winds, F major', bpm: 56, root: 5, scale: MAJOR, sections: [
    { bars: 8, chords: [['Fmaj7', 4], ['Am7', 4], ['Dm7', 4], ['Bbmaj7', 4], ['Gm7', 4], ['Csus4', 4], ['F', 4], ['Dm', 4]], pads: { strings: 0.35 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 1, 2, 3], div: 0.5, vel: 0.45 }, dyn: [0.35, 0.5] },
    { bars: 8, chords: [['Fmaj7', 4], ['Am7', 4], ['Dm7', 4], ['Bbmaj7', 4], ['Gm7', 4], ['Csus4', 4], ['F', 4], ['Dm', 4]], pads: { strings: 0.5, choir: 0.45 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 1, 2, 3], div: 0.5, vel: 0.45 },
      melody: { inst: 'oboe', vel: 0.8, line: 'A4:2 C5:1 F5:1 | E5:3 D5:1 | C5:2 A4:2 | Bb4:4 | A4:2 Bb4:1 C5:1 | D5:3 C5:1 | A4:2 G4:2 | F4:4' }, dyn: [0.5, 0.7] },
    { bars: 8, chords: [['Fmaj7', 4], ['Am7', 4], ['Dm7', 4], ['Bbmaj7', 4], ['Gm7', 4], ['Csus4', 4], ['F', 4], ['Dm', 4]], pads: { strings: 0.7, choir: 0.6 }, bass: 'sustain', perc: 'sparse', arp: { inst: 'harp', pattern: [0, 1, 2, 3], div: 0.5, vel: 0.45 },
      melody: { inst: 'flute', vel: 0.85, line: 'F5:2 E5:1 D5:1 | C5:3 A4:1 | Bb4:2 D5:2 | C5:4 | D5:2 E5:1 F5:1 | G5:3 F5:1 | E5:2 D5:2 | F5:4' },
      counter: { inst: 'oboe', vel: 0.55, line: 'A4:4 | C5:4 | F4:4 | D5:4 | Bb4:4 | G4:4 | A4:4 | A4:4' }, dyn: [0.7, 0.9] },
    { bars: 8, chords: [['Bbmaj7', 8], ['F/A', 8], ['Gm7', 8], ['Csus4', 4], ['C', 4]], pads: { choir: 0.5, strings: 0.4 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 1, 2, 3], div: 0.5, vel: 0.35 },
      melody: { inst: 'flute', vel: 0.75, line: 'D5:4 | C5:4 | Bb4:2 A4:2 | G4:4 | A4:4 | F5:4 | E5:4 | R:4' }, dyn: [0.8, 0.4] },
  ] },
  { id: 'cosmos', title: 'Cosmos Unfolding', subtitle: 'A slow build to brass and timpani, C minor', bpm: 66, root: 0, scale: MINOR, sections: [
    { bars: 8, chords: [['Cm', 4], ['Ab', 4], ['Eb', 4], ['Bb', 4], ['Fm', 4], ['G', 4], ['Cm', 4], ['G', 4]], pads: { cellos: 0.4 }, bass: 'heart', arp: { inst: 'piano', pattern: [0, 1, 2, 1], div: 0.5, vel: 0.4 }, dyn: [0.3, 0.45] },
    { bars: 8, chords: [['Cm', 4], ['Ab', 4], ['Eb', 4], ['Bb', 4], ['Fm', 4], ['G', 4], ['Cm', 4], ['G', 4]], pads: { cellos: 0.5, choir: 0.3 }, bass: 'heart', perc: 'heart', arp: { inst: 'strings', pattern: [0, 2, 1, 3], div: 0.5, vel: 0.4 },
      melody: { inst: 'horns', vel: 0.7, line: 'G4:3 Ab4:1 | Bb4:2 G4:2 | C5:4 | Bb4:2 Ab4:2 | G4:3 F4:1 | Eb4:2 F4:2 | G4:4 | R:4' }, dyn: [0.45, 0.65] },
    { bars: 8, chords: [['Cm', 4], ['Ab', 4], ['Fm', 4], ['Bb', 4], ['Eb', 4], ['Ab', 4], ['G7', 4], ['Cm', 4]], pads: { strings: 0.7, choir: 0.6, cellos: 0.6 }, bass: 'heart', perc: 'march', shepard: true, arp: { inst: 'piano', pattern: [0, 1, 2, 1], div: 0.5, vel: 0.45 },
      melody: { inst: 'horns', vel: 0.85, line: 'C5:3 D5:1 | Eb5:2 C5:2 | F5:4 | Eb5:2 D5:2 | C5:3 Bb4:1 | Ab4:2 Bb4:2 | G4:4 | R:4' },
      counter: { inst: 'strings', vel: 0.6, line: 'G5:4 | Ab5:4 | F5:4 | D5:4 | Eb5:4 | C5:4 | B4:4 | C5:4' }, dyn: [0.65, 0.9] },
    { bars: 8, chords: [['Cm', 8], ['Ab', 8], ['Fm', 4], ['G', 4], ['Cm', 8]], pads: { choir: 0.8, organ: 0.4, cellos: 0.7 }, bass: 'sustain', perc: 'climax',
      melody: { inst: 'strings', vel: 0.9, line: 'G5:4 | Eb5:4 | Ab5:4 | G5:4 | F5:2 Eb5:2 | D5:4 | C5:8' },
      counter: { inst: 'horns', vel: 0.85, line: 'G4:4 | Eb4:4 | Ab4:4 | G4:4 | F4:2 Eb4:2 | D4:4 | C4:8' }, dyn: [0.95, 1] },
  ] },
  { id: 'sirens', title: 'Sirens of the Ice Lake', subtitle: 'Celesta ostinato and flute, B minor', bpm: 60, root: 11, scale: MINOR, sections: [
    { bars: 8, chords: [['Bm', 4], ['Gmaj7', 4], ['D', 4], ['A', 4], ['Em', 4], ['F#m', 4], ['G', 4], ['F#', 4]], pads: { strings: 0.3 }, bass: 'pulse', arp: { inst: 'bells', pattern: [0, 2, 1, 2], div: 0.5, vel: 0.4 }, dyn: [0.35, 0.5] },
    { bars: 8, chords: [['Bm', 4], ['Gmaj7', 4], ['D', 4], ['A', 4], ['Em', 4], ['F#m', 4], ['G', 4], ['F#', 4]], pads: { strings: 0.45 }, bass: 'pulse', arp: { inst: 'bells', pattern: [0, 2, 1, 2], div: 0.5, vel: 0.4 }, arp2: { inst: 'harp', pattern: [0, 1, 2, 3], div: 1, vel: 0.3 },
      melody: { inst: 'flute', vel: 0.8, line: 'F#5:2 E5:1 D5:1 | E5:3 D5:1 | C#5:2 B4:2 | A4:4 | B4:2 D5:1 E5:1 | F#5:3 E5:1 | D5:2 C#5:2 | B4:4' }, dyn: [0.5, 0.65] },
    { bars: 8, chords: [['Bm', 4], ['D', 4], ['G', 4], ['A', 4], ['Bm', 4], ['G', 4], ['F#', 4], ['Bm', 4]], pads: { strings: 0.65, choir: 0.35 }, bass: 'pulse', perc: 'sparse', arp: { inst: 'bells', pattern: [0, 2, 1, 2], div: 0.5, vel: 0.4 },
      melody: { inst: 'flute', vel: 0.85, line: 'B5:2 A5:1 F#5:1 | G5:3 F#5:1 | E5:2 D5:2 | C#5:4 | D5:2 E5:1 F#5:1 | G5:3 A5:1 | F#5:2 E5:2 | D5:4' },
      counter: { inst: 'oboe', vel: 0.5, line: 'D5:4 | F#5:4 | B4:4 | C#5:4 | D5:4 | B4:4 | A#4:4 | B4:4' }, dyn: [0.65, 0.85] },
    { bars: 8, chords: [['Gmaj7', 8], ['D/F#', 8], ['Em', 8], ['F#sus4', 4], ['F#', 4]], pads: { strings: 0.4 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 1, 2, 3, 2, 1], div: 0.5, vel: 0.3 },
      melody: { inst: 'piano', vel: 0.7, line: 'B5:4 | A5:2 F#5:2 | G5:4 | E5:4 | F#5:4 | D5:2 E5:2 | C#5:8' }, dyn: [0.7, 0.35] },
  ] },
  { id: 'requiem', title: 'Requiem for Superposition', subtitle: 'Full orchestra and choir, D minor into D major', bpm: 52, root: 2, scale: MINOR, sections: [
    { bars: 8, chords: [['Dm', 4], ['Gm', 4], ['C', 4], ['F', 4], ['Bb', 4], ['Gm', 4], ['Asus4', 4], ['A', 4]], pads: { strings: 0.45, cellos: 0.4 }, bass: 'sustain', arp: { inst: 'harp', pattern: [0, 1, 2, 3], div: 1, vel: 0.35 }, dyn: [0.35, 0.5] },
    { bars: 8, chords: [['Dm', 4], ['Bb', 4], ['Gm', 4], ['C', 4], ['F', 4], ['Bb', 4], ['Asus4', 2], ['A', 2], ['Dm', 4]], pads: { strings: 0.55, cellos: 0.5, choir: 0.35 }, bass: 'sustain', perc: 'sparse', arp: { inst: 'harp', pattern: [0, 1, 2, 3], div: 1, vel: 0.35 },
      melody: { inst: 'oboe', vel: 0.85, line: 'A4:2 D5:1 F5:1 | E5:3 D5:1 | C5:2 A4:2 | D5:4 | F5:2 G5:1 A5:1 | Bb5:3 A5:1 | G5:2 E5:2 | A4:4' }, dyn: [0.5, 0.7] },
    { bars: 8, chords: [['Dm', 4], ['Bb', 4], ['F', 4], ['C', 4], ['Gm', 4], ['Dm', 4], ['Asus4', 4], ['A', 4]], pads: { choir: 0.7, organ: 0.35, cellos: 0.7 }, bass: 'sustain', perc: 'march', arp: { inst: 'piano', pattern: [0, 1, 2, 3], div: 0.5, vel: 0.4 },
      melody: { inst: 'strings', vel: 0.85, line: 'D5:2 F5:1 A5:1 | G5:3 F5:1 | E5:2 D5:2 | A4:4 | Bb4:2 D5:2 | F5:3 E5:1 | D5:2 C#5:2 | A4:4' },
      counter: { inst: 'horns', vel: 0.6, line: 'A4:4 | Bb4:4 | A4:4 | G4:4 | Bb4:4 | A4:4 | E4:4 | C#5:4' }, dyn: [0.75, 1] },
    { bars: 8, chords: [['Bb', 4], ['F', 4], ['Gm', 4], ['A', 4], ['D', 4], ['G', 4], ['A', 4], ['D', 4]], pads: { choir: 0.8, organ: 0.5, cellos: 0.7, strings: 0.7 }, bass: 'sustain', perc: 'climax', arp: { inst: 'bells', pattern: [0, 1, 2, 3], div: 1, vel: 0.35 },
      melody: { inst: 'flute', vel: 0.9, line: 'D5:2 F5:1 A5:1 | G5:3 F5:1 | E5:2 D5:2 | A4:4 | Bb4:2 D5:2 | F#5:3 E5:1 | D5:2 F#5:2 | D5:4' },
      counter: { inst: 'strings', vel: 0.8, line: 'D6:2 F6:1 A6:1 | G6:3 F6:1 | E6:2 D6:2 | A5:4 | Bb5:2 D6:2 | F#6:3 E6:1 | D6:2 F#6:2 | D6:4' }, dyn: [1, 0.6] },
  ] },
];
