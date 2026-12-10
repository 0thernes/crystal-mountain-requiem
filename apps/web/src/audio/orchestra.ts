import { CHANNELS, midiToNote, type ChannelId, type InstrumentId } from '@cmr/core';
import {
  Channel,
  Compressor,
  EQ3,
  FeedbackDelay,
  Filter,
  FMSynth,
  Gain,
  gainToDb,
  getDestination,
  Limiter,
  MembraneSynth,
  Meter,
  MonoSynth,
  NoiseSynth,
  PluckSynth,
  PolySynth,
  Reverb,
  StereoWidener,
  Synth,
  Time,
  Vibrato,
  Volume,
} from 'tone';

/** `duration` is Tone ticks notation such as "96i". */
export type Voice = (midi: number[], duration: string, time: number, velocity: number) => void;

export interface Master {
  eq: EQ3;
  warmth: Filter;
  comp: Compressor;
  width: StereoWidener;
  delay: FeedbackDelay;
  reverb: Reverb;
  volume: Volume;
  meter: Meter;
}

export interface Orchestra {
  voices: Record<InstrumentId, Voice>;
  channels: Record<ChannelId, Channel>;
  meters: Record<ChannelId, Meter>;
  master: Master;
}

const names = (midi: number[]) => midi.map(midiToNote);
const first = (midi: number[]) => midiToNote(midi[0]!);

/** Builds the synthesized ten-piece orchestra and its master bus. */
export function createOrchestra(): Orchestra {
  const bus = new Gain(1);
  const master: Master = {
    eq: new EQ3({ low: 0, mid: 0, high: 0 }),
    warmth: new Filter({ frequency: 14000, type: 'lowpass', Q: 0.2 }),
    comp: new Compressor({ threshold: -16, ratio: 2.5, attack: 0.02, release: 0.3 }),
    width: new StereoWidener(0.62),
    delay: new FeedbackDelay({ delayTime: 0.62, feedback: 0.22, wet: 0.11 }),
    reverb: new Reverb({ decay: 7.5, preDelay: 0.05, wet: 0.42 }),
    volume: new Volume(-4),
    meter: new Meter({ normalRange: true, smoothing: 0.85 }),
  };
  bus.chain(
    master.eq,
    master.warmth,
    master.comp,
    master.width,
    master.delay,
    master.reverb,
    new Limiter(-1),
    master.volume,
    getDestination(),
  );
  master.volume.connect(master.meter);

  const channels = {} as Record<ChannelId, Channel>;
  const meters = {} as Record<ChannelId, Meter>;
  for (const c of CHANNELS) {
    channels[c.id] = new Channel({ volume: c.volume, pan: 0 }).connect(bus);
    meters[c.id] = new Meter({ normalRange: true, smoothing: 0.8 });
    channels[c.id].connect(meters[c.id]);
  }

  const poly = (max: number, volume: number, options: ConstructorParameters<typeof Synth>[0]) => {
    const synth = new PolySynth(Synth, options as never);
    synth.maxPolyphony = max;
    synth.volume.value = volume;
    return synth;
  };
  const envelope = (attack: number, decay: number, sustain: number, release: number) => ({ attack, decay, sustain, release });
  const sustained =
    (synth: PolySynth): Voice =>
    (m, d, t, v) =>
      synth.triggerAttackRelease(names(m), d, t, v);

  // Strings: a bright saw ensemble over a darker triangle layer.
  const violins = poly(40, -11, {
    oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
    envelope: envelope(0.85, 0.6, 0.85, 2.4),
  });
  const violas = poly(40, -12, {
    oscillator: { type: 'fattriangle', count: 2, spread: 12 },
    envelope: envelope(1.1, 0.5, 0.9, 2.6),
  });
  const stringFilter = new Filter({ frequency: 1900, type: 'lowpass', Q: 0.6, rolloff: -24 });
  violins.chain(stringFilter, new Vibrato({ frequency: 5.2, depth: 0.07, wet: 0.7 }), channels.strings);
  violas.connect(stringFilter);

  const cellos = poly(12, -10, {
    oscillator: { type: 'fatsawtooth', count: 3, spread: 14 },
    envelope: envelope(0.7, 0.5, 0.85, 2.2),
  });
  cellos.chain(
    new Filter({ frequency: 900, type: 'lowpass', Q: 0.8, rolloff: -24 }),
    new Vibrato({ frequency: 4.6, depth: 0.06, wet: 0.6 }),
    channels.strings,
  );

  // A chosen chord voice adds the string chords to its own part, and long releases overlap.
  const pad = poly(32, -12, { oscillator: { type: 'fatsine', count: 3, spread: 22 }, envelope: envelope(2.5, 1, 0.9, 4) });
  pad.chain(new Filter({ frequency: 700, type: 'lowpass' }), channels.strings);

  // Piano: a decaying body plus a short octave partial for the hammer.
  const pianoBody = poly(24, -8, { oscillator: { type: 'triangle' }, envelope: envelope(0.004, 1.7, 0.08, 1.5) });
  const hammer = poly(24, -18, { oscillator: { type: 'sine' }, envelope: envelope(0.002, 0.5, 0, 0.5) });
  const pianoFilter = new Filter({ frequency: 3400, type: 'lowpass', Q: 0.3 });
  pianoBody.chain(pianoFilter, channels.piano);
  hammer.connect(pianoFilter);

  const wind = (
    oscillator: 'sawtooth' | 'square' | 'triangle',
    q: number,
    rolloff: -12 | -24,
    base: number,
    octaves: number,
    volume: number,
    vibrato: [number, number, number],
  ) => {
    const synth = new MonoSynth({
      oscillator: { type: oscillator },
      filter: { type: 'lowpass', Q: q, rolloff },
      filterEnvelope: { attack: 0.22, decay: 0.45, sustain: 0.55, release: 0.7, baseFrequency: base, octaves },
      envelope: envelope(0.15, 0.3, 0.82, 0.6),
      portamento: 0.03,
      volume,
    });
    synth.chain(new Vibrato({ frequency: vibrato[0], depth: vibrato[1], wet: vibrato[2] }), channels.winds);
    return synth;
  };
  const oboe = wind('sawtooth', 2.4, -12, 620, 2.1, -12, [5.5, 0.09, 0.8]);
  const duduk = wind('square', 1.6, -24, 380, 1.6, -14, [4.4, 0.12, 0.85]);
  const flute = wind('triangle', 1, -12, 1200, 1.5, -10, [5, 0.06, 0.7]);
  const breath = new NoiseSynth({ noise: { type: 'pink' }, envelope: envelope(0.15, 0.4, 0.1, 0.4), volume: -32 });
  breath.chain(new Filter({ frequency: 2600, type: 'bandpass', Q: 1.4 }), channels.winds);

  const horns = new PolySynth(MonoSynth, {
    oscillator: { type: 'sawtooth' },
    filter: { type: 'lowpass', Q: 1.1, rolloff: -24 },
    filterEnvelope: { attack: 0.5, decay: 0.6, sustain: 0.6, release: 1.2, baseFrequency: 220, octaves: 2.3 },
    envelope: envelope(0.35, 0.4, 0.85, 1.4),
  });
  horns.maxPolyphony = 8;
  horns.volume.value = -13;
  horns.connect(channels.brass);

  // A plucked string has no velocity of its own, so each pluck sets its string's level.
  const harpLevel = 3;
  const harpStrings = Array.from({ length: 10 }, () => {
    const pluck = new PluckSynth({ attackNoise: 0.7, dampening: 3600, resonance: 0.93, release: 1.4, volume: harpLevel });
    return pluck.connect(channels.harp);
  });
  let nextString = 0;

  const bells = new PolySynth(FMSynth, {
    harmonicity: 3.01,
    modulationIndex: 7,
    oscillator: { type: 'sine' },
    modulation: { type: 'sine' },
    envelope: envelope(0.002, 1.9, 0, 1.3),
    modulationEnvelope: envelope(0.002, 0.35, 0, 0.2),
  });
  bells.maxPolyphony = 28;
  bells.volume.value = -13;
  bells.connect(channels.harp);

  const timpani = new MembraneSynth({
    pitchDecay: 0.09,
    octaves: 1.6,
    oscillator: { type: 'sine' },
    envelope: envelope(0.003, 1.3, 0.01, 1.1),
    volume: -6,
  });
  timpani.chain(new Filter({ frequency: 420, type: 'lowpass' }), channels.perc);
  const roll = new NoiseSynth({ noise: { type: 'pink' }, envelope: envelope(0.8, 1.2, 0.3, 1.4), volume: -20 });
  roll.chain(new Filter({ frequency: 700, type: 'lowpass' }), channels.perc);
  const wash = new NoiseSynth({ noise: { type: 'white' }, envelope: envelope(0.02, 2.5, 0, 1), volume: -26 });
  wash.chain(new Filter({ frequency: 5000, type: 'highpass' }), channels.perc);

  // Choir: a saw ensemble shaped by three vowel formants ("ah").
  const choir = poly(16, -6, {
    oscillator: { type: 'fatsawtooth', count: 3, spread: 26 },
    envelope: envelope(1.5, 0.5, 0.9, 2.8),
  });
  const mouth = new Gain(0.9);
  for (const [frequency, q, level] of [
    [660, 5.5, 1],
    [1160, 6.5, 1],
    [2500, 8, 0.35],
  ] as const) {
    const formant = new Filter({ frequency, type: 'bandpass', Q: q });
    choir.connect(formant);
    formant.chain(new Gain(level), mouth);
  }
  mouth.chain(new Vibrato({ frequency: 4.3, depth: 0.05, wet: 0.7 }), channels.choir);

  const organ = poly(32, -14, {
    oscillator: { type: 'custom', partials: [1, 0.55, 0.35, 0.28, 0.18, 0.12, 0.08] },
    envelope: envelope(0.35, 0.2, 1, 1.3),
  });
  organ.chain(new Filter({ frequency: 2400, type: 'lowpass' }), channels.choir);

  const bass = new MonoSynth({
    oscillator: { type: 'sine' },
    filter: { type: 'lowpass', Q: 0.5 },
    filterEnvelope: { attack: 0.3, decay: 0.5, sustain: 0.6, release: 1, baseFrequency: 130, octaves: 1.4 },
    envelope: envelope(0.25, 0.4, 0.9, 1.6),
    volume: -6,
  });
  const sub = new Synth({ oscillator: { type: 'triangle' }, envelope: envelope(0.3, 0.4, 0.8, 1.4), volume: -18 });
  bass.connect(channels.bass);
  sub.chain(new Filter({ frequency: 300, type: 'lowpass' }), channels.bass);

  const voices: Record<InstrumentId, Voice> = {
    strings: (m, d, t, v) => {
      violins.triggerAttackRelease(names(m), d, t, v);
      violas.triggerAttackRelease(names(m), d, t, v * 0.8);
    },
    cellos: sustained(cellos),
    pad: sustained(pad),
    piano: (m, d, t, v) => {
      pianoBody.triggerAttackRelease(names(m), d, t, v);
      hammer.triggerAttackRelease(names(m.map((n) => n + 12)), 0.4, t, v * 0.5);
    },
    oboe: (m, d, t, v) => oboe.triggerAttackRelease(first(m), d, t, v),
    duduk: (m, d, t, v) => duduk.triggerAttackRelease(first(m), d, t, v),
    flute: (m, d, t, v) => {
      flute.triggerAttackRelease(first(m), d, t, v);
      breath.triggerAttackRelease(Math.min(0.6, Time(d).toSeconds() * 0.6), t, v * 0.6);
    },
    horns: (m, d, t, v) => horns.triggerAttackRelease(names(m), d, t, v),
    harp: (m, _d, t, v) => {
      for (const note of names(m)) {
        const string = harpStrings[nextString++ % harpStrings.length]!;
        string.volume.setValueAtTime(harpLevel + gainToDb(v), t);
        string.triggerAttack(note, t);
      }
    },
    bells: (m, d, t, v) => bells.triggerAttackRelease(names(m), d, t, v),
    choir: sustained(choir),
    organ: sustained(organ),
    timp: (m, d, t, v) => timpani.triggerAttackRelease(first(m), d, t, v),
    roll: (_m, d, t, v) => roll.triggerAttackRelease(d, t, v),
    wash: (_m, d, t, v) => wash.triggerAttackRelease(d, t, v),
    bass: (m, d, t, v) => {
      bass.triggerAttackRelease(first(m), d, t, v);
      sub.triggerAttackRelease(first(m), d, t, v * 0.8);
    },
  };

  return { voices, channels, meters, master };
}
