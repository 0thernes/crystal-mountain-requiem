export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

const PITCH_CLASS: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

export function noteToMidi(name: string): number {
  const m = /^([A-G][#b]?)(-?\d+)$/.exec(name);
  if (!m) throw new Error(`Invalid note name: ${name}`);
  return (Number(m[2]) + 1) * 12 + PITCH_CLASS[m[1]!]!;
}

export function midiToNote(midi: number): string {
  if (!Number.isFinite(midi)) throw new Error(`Invalid MIDI number: ${midi}`);
  const m = Math.round(midi);
  return `${NOTE_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}

const QUALITIES: Record<string, readonly number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7],
  '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14],
  m9: [0, 3, 7, 10, 14], '9': [0, 4, 7, 10, 14], '5': [0, 7], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9],
  mmaj7: [0, 3, 7, 11], m7b5: [0, 3, 6, 10], '7sus4': [0, 5, 7, 10], maj9: [0, 4, 7, 11, 14],
};

export interface Chord {
  symbol: string;
  root: number;
  intervals: readonly number[];
  bass: number;
}

export function parseChord(symbol: string): Chord {
  const [main = '', slash] = symbol.split('/');
  const m = /^([A-G][#b]?)(.*)$/.exec(main);
  const quality = m ? QUALITIES[m[2]!] : undefined;
  if (!m || !quality) throw new Error(`Unknown chord: ${symbol}`);
  const root = PITCH_CLASS[m[1]!]!;
  const bass = slash === undefined ? root : PITCH_CLASS[slash];
  if (bass === undefined) throw new Error(`Unknown bass note in chord: ${symbol}`);
  return { symbol, root, intervals: quality, bass };
}

/** Voices a chord inside [low, high], moving each tone as little as possible from the previous voicing. */
export function voiceChord(chord: Chord, previous: readonly number[] | null, low = 52, high = 69): number[] {
  const notes: number[] = [];
  const middle = (low + high) / 2;
  for (const interval of chord.intervals) {
    const pc = (chord.root + interval) % 12;
    let best: number | null = null;
    let bestDistance = Infinity;
    for (let m = low; m <= high; m++) {
      if (m % 12 !== pc) continue;
      const d = previous?.length ? Math.min(...previous.map((p) => Math.abs(p - m))) : Math.abs(m - middle);
      if (d < bestDistance) {
        bestDistance = d;
        best = m;
      }
    }
    if (best !== null && !notes.includes(best)) notes.push(best);
  }
  return notes.sort((a, b) => a - b);
}

export interface LineNote {
  beat: number;
  beats: number;
  midi: number;
  velocity: number;
}

/** Parses melody text: `D5:1 F5:2:0.8 R:4 | ...` (note:beats[:velocity], R = rest, | ignored). */
export function parseLine(text: string): { notes: LineNote[]; beats: number } {
  const notes: LineNote[] = [];
  let beat = 0;
  for (const token of text.trim().split(/\s+/)) {
    if (!token || token === '|') continue;
    const [name = '', length = '1', velocity] = token.split(':');
    const beats = Number(length);
    if (!(beats > 0)) throw new Error(`Invalid note length: ${token}`);
    if (name !== 'R') {
      notes.push({ beat, beats, midi: noteToMidi(name), velocity: velocity === undefined ? 1 : Number(velocity) });
    }
    beat += beats;
  }
  return { notes, beats: beat };
}
