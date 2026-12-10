import { clamp, lerp } from '../math.ts';
import { mulberry32, type Random } from '../rng.ts';
import type { InstrumentId } from './instruments.ts';
import type { Section, Song } from './songs.ts';
import { noteToMidi, parseChord, parseLine, voiceChord, type Chord } from './theory.ts';

export interface ScoreEvent {
  /** Start, in beats from the top of the piece. */
  beat: number;
  /** Length in beats. */
  beats: number;
  /** MIDI note numbers; empty for unpitched percussion. */
  notes: number[];
  velocity: number;
}

export interface Score {
  events: Partial<Record<InstrumentId, ScoreEvent[]>>;
  beats: number;
}

export interface PerformanceOptions {
  /** Seed for humanization and reordering. */
  variation: number;
  /** 0 = flat dynamics, 1 = as written. */
  expression: number;
  /** 0 = mechanical, 1 = loose. */
  humanize: number;
  melodyVoice: InstrumentId | null;
  chordVoice: InstrumentId | null;
}

export const DEFAULT_PERFORMANCE: PerformanceOptions = {
  variation: 1,
  expression: 0.8,
  humanize: 0.5,
  melodyVoice: null,
  chordVoice: null,
};

type Emit = (inst: InstrumentId, beat: number, notes: number[], beats: number, velocity: number) => void;

interface ChordSpan {
  beat: number;
  chord: Chord;
  voicing: number[];
  beats: number;
}

interface SectionContext {
  song: Song;
  section: Section;
  start: number;
  beats: number;
  rnd: Random;
  options: PerformanceOptions;
  emit: Emit;
  /** Section dynamic at an absolute beat. */
  dynamic: (beat: number) => number;
}

/** Turns a song into timed note events. Pure: the same inputs always give the same score. */
export function composeScore(song: Song, options: PerformanceOptions = DEFAULT_PERFORMANCE): Score {
  const rnd = mulberry32(1000 + song.bpm * 7 + options.variation * 131);
  const events: Score['events'] = {};
  const emit: Emit = (inst, beat, notes, beats, velocity) => {
    (events[inst] ??= []).push({ beat, beats: Math.max(0.05, beats), notes, velocity: clamp(velocity, 0.02, 1) });
  };

  let start = 0;
  for (const section of song.sections) {
    const beats = section.bars * 4;
    const sectionStart = start;
    const dynamic = (beat: number) => {
      const f = clamp((beat - sectionStart) / beats, 0, 1);
      return lerp(1, lerp(section.dyn[0], section.dyn[1], f), options.expression);
    };
    const ctx: SectionContext = { song, section, start, beats, rnd, options, emit, dynamic };
    const spans = playHarmony(ctx);
    playLines(ctx);
    playPercussion(ctx, spans);
    if (section.shepard) playShepard(ctx);
    start += beats;
  }
  return { events, beats: start };
}

function playHarmony(ctx: SectionContext): ChordSpan[] {
  const { section, options, emit, dynamic } = ctx;
  const spans: ChordSpan[] = [];
  let beat = ctx.start;
  let previous: number[] | null = null;

  for (const [symbol, length] of section.chords) {
    const chord = parseChord(symbol);
    const voicing = voiceChord(chord, previous);
    previous = voicing;
    spans.push({ beat, chord, voicing, beats: length });
    const root = 36 + chord.bass;
    const fifth = root + 7;
    const dyn = dynamic(beat);

    for (const [pad, level] of Object.entries(section.pads ?? {}) as Array<[InstrumentId, number]>) {
      const v = level * dyn;
      if (pad === 'cellos') emit('cellos', beat, [root + 12, fifth + 12], length * 0.98, v * 0.9);
      else if (pad === 'choir') emit('choir', beat, voicing.slice(-3), length * 0.98, v);
      else if (pad === 'organ') emit('organ', beat, [root + 12, ...voicing], length * 0.99, v);
      else if (pad === 'pad') emit('pad', beat, [root + 12, voicing[voicing.length - 1]!], length, v);
      else {
        const inst = pad === 'strings' && options.chordVoice ? options.chordVoice : pad;
        emit(inst, beat, voicing, length * 0.98, v);
      }
    }

    playBass(ctx, beat, length, root, fifth, dyn);
    for (const arp of [section.arp, section.arp2]) {
      if (!arp) continue;
      let k = 0;
      for (let b = 0; b + 1e-6 < length; b += arp.div, k++) {
        const index = arp.pattern[k % arp.pattern.length]!;
        const octave = (arp.oct ?? 0) * 12 + (index >= voicing.length ? 12 : 0);
        const human = 1 - options.humanize * 0.25 * ctx.rnd();
        emit(
          arp.inst,
          beat + b,
          [voicing[index % voicing.length]! + octave],
          arp.div * 0.92,
          arp.vel * dynamic(beat + b) * human * (k % 4 === 0 ? 1.05 : 0.9),
        );
      }
    }
    if (section.ticks) {
      for (let b = 0; b < length; b++) {
        emit('bells', beat + b, [(b % 2 === 0 ? root : fifth) + 36], 0.3, (b % 4 === 0 ? 0.34 : 0.24) * dynamic(beat + b));
      }
    }
    beat += length;
  }
  return spans;
}

function playBass(ctx: SectionContext, beat: number, length: number, root: number, fifth: number, dyn: number): void {
  const { section, emit } = ctx;
  const mode = section.bass ?? 'sustain';
  if (mode === 'sustain') emit('bass', beat, [root], length * 0.97, 0.75 * dyn);
  else if (mode === 'pulse') {
    for (let b = 0; b < length; b += 2) emit('bass', beat + b, [root], 1.9, (b % 4 === 0 ? 0.8 : 0.6) * dyn);
  } else if (mode === 'heart') {
    for (let b = 0; b < length; b += 4) {
      emit('bass', beat + b, [root], 1.2, 0.85 * dyn);
      emit('bass', beat + b + 1.5, [root], 0.8, 0.55 * dyn);
    }
  } else if (mode === 'walk') {
    for (let b = 0; b < length; b += 4) {
      emit('bass', beat + b, [root], 1.9, 0.8 * dyn);
      emit('bass', beat + b + 2, [fifth], 1.9, 0.6 * dyn);
    }
  } else emit('bass', beat, [noteToMidi(mode.slice('pedal:'.length))], length * 0.98, 0.7 * dyn);
}

function playLines(ctx: SectionContext): void {
  const { section, options, emit, dynamic } = ctx;
  for (const [role, part] of [
    ['melody', section.melody],
    ['counter', section.counter],
  ] as const) {
    if (!part) continue;
    let inst = part.inst;
    if (options.melodyVoice) {
      if (role === 'melody') inst = options.melodyVoice;
      // Both lines on one single-voice instrument would cut each other off, so the counter
      // takes over the instrument the melody was written for.
      else if (part.inst === options.melodyVoice && section.melody) inst = section.melody.inst;
    }
    for (const note of parseLine(part.line).notes) {
      const beat = ctx.start + note.beat;
      const human = 1 - options.humanize * 0.18 * ctx.rnd();
      emit(inst, beat, [note.midi + (part.oct ?? 0) * 12], note.beats * 0.95, part.vel * note.velocity * dynamic(beat) * human);
    }
  }
}

function playPercussion(ctx: SectionContext, spans: ChordSpan[]): void {
  const { section, emit, dynamic } = ctx;
  const style = section.perc;
  if (!style) return;
  for (let bar = 0; bar < section.bars; bar++) {
    const beat = ctx.start + bar * 4;
    const dyn = dynamic(beat);
    const span = spans.filter((s) => s.beat <= beat).pop() ?? spans[0]!;
    // Timpani live around octave 2.
    const root = 36 + span.chord.bass;
    const fifth = root + 7;
    const hits: Array<[number, number, number]> = [];
    if (style === 'sparse') {
      if (bar % 4 === 0) hits.push([0, root, 0.5]);
      if (bar % 4 === 2) hits.push([2, fifth, 0.35]);
    } else if (style === 'heart') hits.push([0, root, 0.45], [2, root, 0.35]);
    else if (style === 'march') hits.push([0, root, 0.6], [2, root, 0.45], [3.5, fifth, 0.35]);
    else hits.push([0, root, 0.75], [1, fifth, 0.4], [2, root, 0.6], [3, fifth, 0.45]);

    for (const [offset, note, velocity] of hits) emit('timp', beat + offset, [note], 1.2, velocity * dyn);
    if ((style === 'march' || style === 'climax') && bar === section.bars - 1) {
      emit('roll', beat, [], 3.6, 0.7 * dyn);
      if (style === 'climax') emit('wash', beat + 3.5, [], 1.5, 0.5 * dyn);
    }
    if (style === 'climax' && bar === 0) emit('wash', beat, [], 2, 0.5 * dyn);
  }
}

/** Three octave-spaced voices climbing through the scale, faded at the edges: it seems to rise forever. */
function playShepard(ctx: SectionContext): void {
  const { song, emit, dynamic, beats } = ctx;
  const base = 48 + song.root;
  const toScale = (pitch: number): number => {
    const rel = pitch - base;
    const octave = Math.floor(rel / 12);
    const within = rel - octave * 12;
    let best = song.scale[0]!;
    for (const degree of song.scale) if (Math.abs(degree - within) < Math.abs(best - within)) best = degree;
    return base + octave * 12 + best;
  };
  for (let voice = 0; voice < 3; voice++) {
    for (let i = 0; i < beats; i++) {
      const pitch = base + voice * 12 + (i / beats) * 12;
      const velocity = Math.sin(Math.PI * ((pitch - base) / 36)) ** 2 * 0.32 * dynamic(ctx.start + i);
      if (velocity >= 0.03) emit('strings', ctx.start + i, [toScale(pitch)], 0.8, velocity);
    }
  }
}
