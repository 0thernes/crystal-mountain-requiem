import { clamp, midiToNote, smoothstep, type Song } from '@cmr/core';
import { Filter, FMSynth, Gain, LFO, Noise, NoiseSynth, now, Oscillator, Panner, PolySynth, Synth, type InputNode } from 'tone';
import type { MixSettings } from './mix.ts';

export interface SoundScape {
  /** Player speed as a fraction of normal flight. */
  speed: number;
  altitude: number;
  waterLevel: number;
  lakeDistance: number;
  gateDistance: number;
  wind: number;
  rain: number;
  aurora: number;
  night: number;
}

/** Procedural sound effects that follow the world: wind, water, rain, birds, aurora, the gate. */
export class Ambience {
  private readonly windGain = new Gain(0);
  private readonly waterGain = new Gain(0);
  private readonly rainGain = new Gain(0);
  private readonly whooshGain = new Gain(0);
  private readonly droneGain = new Gain(0);
  private readonly portalGain = new Gain(0);
  private readonly auroraGains: Gain[] = [];
  private readonly drip = new Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.03 },
    volume: -22,
  });
  private readonly dripPan = new Panner(0);
  private readonly thunder = new NoiseSynth({
    noise: { type: 'brown' },
    envelope: { attack: 0.4, decay: 4.5, sustain: 0, release: 2 },
    volume: -8,
  });
  private readonly chime = new PolySynth(FMSynth, {
    harmonicity: 2.5,
    modulationIndex: 9,
    oscillator: { type: 'sine' },
    envelope: { attack: 0.003, decay: 2.6, sustain: 0, release: 2 },
    modulationEnvelope: { attack: 0.002, decay: 0.3, sustain: 0, release: 0.3 },
  });
  private readonly chimePan = new Panner(0);
  private readonly birds: Array<{ synth: Synth; pan: Panner }> = [];
  private readonly jelly = new Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.01, decay: 0.5, sustain: 0, release: 0.3 },
    volume: -16,
  });
  private readonly jellyPan = new Panner(0);
  private nextBird = 0;
  private nextDrip = 0;
  private nextThunder = 0;
  private lastPlop = 0;
  private readonly mix: () => MixSettings;

  constructor(out: InputNode, mix: () => MixSettings) {
    this.mix = mix;
    const noiseBed = (type: 'pink' | 'brown' | 'white', filters: Filter[], gain: Gain) => {
      const noise = new Noise(type).start();
      const modulation = new Gain(1);
      noise.chain(...filters, modulation, gain, out);
      return modulation;
    };
    const lfo = (frequency: number, min: number, max: number) => new LFO({ frequency, min, max }).start();

    const windFilter = new Filter({ frequency: 500, type: 'bandpass', Q: 0.45 });
    lfo(0.19, 0.45, 1).connect(noiseBed('pink', [windFilter], this.windGain).gain);
    lfo(0.07, 240, 950).connect(windFilter.frequency);
    const waterFilter = new Filter({ frequency: 520, type: 'lowpass' });
    lfo(0.23, 0.35, 1).connect(noiseBed('brown', [waterFilter], this.waterGain).gain);
    lfo(0.11, 300, 900).connect(waterFilter.frequency);
    noiseBed(
      'white',
      [new Filter({ frequency: 1900, type: 'highpass' }), new Filter({ frequency: 6500, type: 'lowpass' })],
      this.rainGain,
    );
    noiseBed('pink', [new Filter({ frequency: 330, type: 'bandpass', Q: 0.8 })], this.whooshGain);

    this.drip.chain(this.dripPan, out);
    this.thunder.chain(new Filter({ frequency: 140, type: 'lowpass' }), out);
    this.chime.maxPolyphony = 12;
    this.chime.volume.value = -12;
    this.chime.chain(this.chimePan, out);
    this.jelly.chain(this.jellyPan, out);
    for (let i = 0; i < 2; i++) {
      const synth = new Synth({
        oscillator: { type: 'sine' },
        envelope: { attack: 0.02, decay: 0.12, sustain: 0.15, release: 0.16 },
        volume: -18,
      });
      const pan = new Panner(0);
      synth.chain(pan, out);
      this.birds.push({ synth, pan });
    }
    [2400, 3620, 4810].forEach((frequency, i) => {
      const oscillator = new Oscillator(frequency, 'sine').start();
      const gain = new Gain(0);
      const shimmer = new Gain(1);
      oscillator.chain(shimmer, gain, out);
      lfo(0.05 + i * 0.03, 0.2, 1).connect(shimmer.gain);
      lfo(0.02 + i * 0.01, -12, 12).connect(oscillator.detune);
      this.auroraGains.push(gain);
    });

    const droneFilter = new Filter({ frequency: 220, type: 'lowpass' });
    const droneShimmer = new Gain(1);
    new Oscillator(48, 'sine').start().connect(droneFilter);
    new Oscillator(96.5, 'triangle').start().chain(new Gain(0.35), droneFilter);
    droneFilter.chain(droneShimmer, this.droneGain, out);
    lfo(0.045, 0.5, 1).connect(droneShimmer.gain);

    const portal = new PolySynth(Synth, {
      oscillator: { type: 'fatsine', count: 3, spread: 30 },
      envelope: { attack: 2, decay: 0.5, sustain: 1, release: 3 },
    });
    portal.volume.value = -14;
    portal.chain(new Filter({ frequency: 900, type: 'lowpass' }), this.portalGain, out);
    portal.triggerAttack(['D2', 'A2', 'D3', 'F#3', 'A3']);
  }

  /** Call about ten times a second. `t` is the game clock. */
  update(t: number, s: SoundScape): void {
    const mix = this.mix();
    const level = mix.ambienceLevel;
    const on = (k: keyof MixSettings['ambience']) => (mix.ambience[k] ? 1 : 0);
    const ramp = (gain: Gain, value: number, time = 0.6) => gain.gain.rampTo(value * level, time);
    ramp(this.windGain, on('wind') * (0.05 + s.wind * 0.22 + s.speed * 0.08 + clamp(s.altitude / 80, 0, 1) * 0.08));
    ramp(
      this.waterGain,
      on('water') * 0.35 * smoothstep(90, 10, s.lakeDistance) * clamp(1 - (s.altitude - s.waterLevel) / 40, 0.15, 1),
    );
    ramp(this.rainGain, on('rain') * s.rain * 0.16);
    ramp(this.whooshGain, on('whoosh') * clamp(s.speed - 0.6, 0, 3) * 0.12);
    ramp(this.droneGain, on('drone') * 0.18);
    ramp(this.portalGain, on('portal') * smoothstep(60, 6, s.gateDistance));
    const shimmer = on('aurora') * s.aurora * s.night * 0.018;
    this.auroraGains.forEach((g, i) => ramp(g, shimmer * (1 - i * 0.25), 1.5));

    if (on('birds') && s.night < 0.85 && t > this.nextBird && level > 0) this.chirp(t, s.night, level);
    if (on('rain') && s.rain > 0.05 && t > this.nextDrip && level > 0) {
      this.nextDrip = t + 0.05 + Math.random() * (0.6 / s.rain);
      this.dripPan.pan.value = Math.random() * 2 - 1;
      this.drip.triggerAttackRelease(2200 + Math.random() * 3200, 0.05, now(), Math.min(1, 0.35 * level * s.rain));
    }
    if (on('rain') && s.rain > 0.3 && t > this.nextThunder && level > 0) {
      this.nextThunder = t + 25 + Math.random() * 50;
      this.thunder.triggerAttackRelease(3.5, now() + Math.random(), Math.min(1, 0.8 * level * s.rain));
    }
  }

  /** A crystal ringing in the key of the current piece. */
  ring(song: Song, pan: number, velocity: number): void {
    const mix = this.mix();
    if (!mix.ambience.chimes || mix.ambienceLevel === 0) return;
    const degree = song.scale[Math.floor(Math.random() * song.scale.length)]!;
    const note = midiToNote(72 + song.root + degree + mix.transpose + (Math.random() < 0.3 ? 12 : 0));
    this.chimePan.pan.rampTo(clamp(pan, -1, 1), 0.05);
    this.chime.triggerAttackRelease(note, 2.5, now() + 0.01, clamp(velocity * mix.ambienceLevel, 0.05, 1));
  }

  plop(pan: number, velocity: number): void {
    const mix = this.mix();
    const t = now();
    // A single voice: starting two notes at the same instant is an error.
    if (!mix.ambience.jelly || mix.ambienceLevel === 0 || t - this.lastPlop < 0.12) return;
    this.lastPlop = t;
    this.jellyPan.pan.value = clamp(pan, -1, 1);
    const frequency = 380 + Math.random() * 300;
    this.jelly.triggerAttackRelease(frequency, 0.4, t, clamp(velocity * mix.ambienceLevel, 0, 1));
    this.jelly.frequency.setValueAtTime(frequency, t);
    this.jelly.frequency.exponentialRampToValueAtTime(frequency * 0.45, t + 0.3);
  }

  private chirp(t: number, night: number, level: number): void {
    this.nextBird = t + 4 + Math.random() * 14;
    const bird = this.birds[Math.floor(Math.random() * this.birds.length)]!;
    bird.pan.pan.value = Math.random() * 1.6 - 0.8;
    const start = now() + 0.05;
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const time = start + i * 0.18 + Math.random() * 0.04;
      const from = 2200 + Math.random() * 1400;
      bird.synth.triggerAttackRelease(from, 0.11, time, clamp(0.5 * level * (1 - night * 0.5), 0, 1));
      bird.synth.frequency.setValueAtTime(from, time);
      bird.synth.frequency.exponentialRampToValueAtTime(from * (1.25 + Math.random() * 0.5), time + 0.09);
    }
  }
}
