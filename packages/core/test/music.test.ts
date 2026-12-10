import { describe, expect, it } from 'vitest';
import {
  composeScore,
  DEFAULT_PERFORMANCE,
  midiToNote,
  noteToMidi,
  parseChord,
  parseLine,
  SONGS,
  UNPITCHED,
  voiceChord,
  type InstrumentId,
} from '../src/index.ts';

describe('theory', () => {
  it('round-trips note names and MIDI numbers', () => {
    for (let m = 24; m <= 96; m++) expect(noteToMidi(midiToNote(m))).toBe(m);
    expect(noteToMidi('A4')).toBe(69);
    expect(noteToMidi('Bb4')).toBe(noteToMidi('A#4'));
  });

  it('rejects bad input instead of producing "undefinedNaN"', () => {
    expect(() => midiToNote(Number.NaN)).toThrow();
    expect(() => noteToMidi('H2')).toThrow();
    expect(() => parseChord('Dmaj13')).toThrow();
  });

  it('keeps voicings inside the requested range', () => {
    let previous: number[] | null = null;
    for (const symbol of ['Dm', 'Bb', 'Gm', 'A', 'F', 'Cm', 'Am/G', 'F#add9']) {
      previous = voiceChord(parseChord(symbol), previous, 52, 69);
      expect(previous.length).toBeGreaterThanOrEqual(3);
      for (const n of previous) expect(n).toBeGreaterThanOrEqual(52);
      for (const n of previous) expect(n).toBeLessThanOrEqual(69);
    }
  });
});

describe('songs', () => {
  it('has ten pieces with unique ids', () => {
    expect(SONGS).toHaveLength(10);
    expect(new Set(SONGS.map((s) => s.id)).size).toBe(10);
  });

  it.each(SONGS.map((s) => [s.id, s] as const))('%s: every chord track and melody fills its section', (_, song) => {
    for (const section of song.sections) {
      const beats = section.bars * 4;
      expect(section.chords.reduce((sum, [, length]) => sum + length, 0)).toBe(beats);
      if (section.melody) expect(parseLine(section.melody.line).beats).toBe(beats);
      if (section.counter) expect(parseLine(section.counter.line).beats).toBe(beats);
    }
  });
});

describe('composeScore', () => {
  it.each(SONGS.map((s) => [s.id, s] as const))('%s: emits only playable events', (_, song) => {
    const score = composeScore(song);
    expect(score.beats).toBe(song.sections.reduce((sum, s) => sum + s.bars * 4, 0));
    for (const [inst, events] of Object.entries(score.events)) {
      for (const e of events!) {
        expect(e.beat).toBeGreaterThanOrEqual(0);
        expect(e.beat).toBeLessThan(score.beats);
        expect(e.velocity).toBeGreaterThan(0);
        expect(e.velocity).toBeLessThanOrEqual(1);
        // Regression: the timpani used to receive note *names*, which became NaN and played nothing.
        if (UNPITCHED.has(inst as InstrumentId)) expect(e.notes).toEqual([]);
        else {
          expect(e.notes.length).toBeGreaterThan(0);
          for (const n of e.notes) expect(Number.isInteger(n)).toBe(true);
        }
      }
    }
  });

  it('writes timpani parts for the pieces that call for percussion', () => {
    const withPercussion = SONGS.filter((s) => s.sections.some((sec) => sec.perc));
    expect(withPercussion.length).toBeGreaterThan(5);
    for (const song of withPercussion) {
      const hits = composeScore(song).events.timp ?? [];
      expect(hits.length).toBeGreaterThan(0);
      for (const hit of hits) expect(hit.notes[0]).toBeGreaterThanOrEqual(36);
    }
  });

  it('is deterministic for the same variation and differs for another', () => {
    const song = SONGS[0]!;
    expect(composeScore(song)).toEqual(composeScore(song));
    expect(composeScore(song, { ...DEFAULT_PERFORMANCE, variation: 2 })).not.toEqual(composeScore(song));
  });

  it('applies the melody voice override', () => {
    const song = SONGS.find((s) => s.id === 'ash')!;
    const score = composeScore(song, { ...DEFAULT_PERFORMANCE, melodyVoice: 'duduk' });
    expect(score.events.oboe).toBeUndefined();
    expect(score.events.duduk!.length).toBeGreaterThan(0);
  });
});
