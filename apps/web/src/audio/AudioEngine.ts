import { composeScore, MONOPHONIC, SONGS, clamp, type ChannelId, type InstrumentId, type Song } from '@cmr/core';
import { getContext, getTransport, now, Part, Recorder, start } from 'tone';
import { Ambience, type SoundScape } from './ambience.ts';
import type { MasterKey, MixSettings } from './mix.ts';
import { createOrchestra, type Orchestra } from './orchestra.ts';

export interface Recording {
  blob: Blob;
  extension: string;
}

interface PartEvent {
  time: string;
  notes: number[];
  duration: string;
  velocity: number;
}

/**
 * Owns the Tone.js graph, the transport and the current piece. Nothing is created until
 * `init`, which must follow a user gesture; settings changed earlier are applied then.
 */
export class AudioEngine {
  songIndex = 0;
  playing = false;
  recording = false;
  /** Called when the track or the play state changes. */
  onChange: () => void = () => {};
  private orchestra: Orchestra | null = null;
  private ambience: Ambience | null = null;
  private recorder: Recorder | null = null;
  private parts: Part<PartEvent>[] = [];
  private lengthTicks = 0;
  private loaded = false;
  private initPromise: Promise<void> | null = null;
  private advanceTimer: number | undefined;
  private readonly settings: () => MixSettings;

  constructor(settings: () => MixSettings) {
    this.settings = settings;
  }

  get ready(): boolean {
    return this.orchestra !== null;
  }

  get song(): Song {
    return SONGS[this.songIndex]!;
  }

  /** Safe to call repeatedly and concurrently; the graph is built exactly once. */
  init(): Promise<void> {
    this.initPromise ??= this.build().catch((error: unknown) => {
      this.initPromise = null;
      throw error;
    });
    return this.initPromise;
  }

  private async build(): Promise<void> {
    await start();
    getContext().lookAhead = 0.2;
    const orchestra = createOrchestra();
    this.ambience = new Ambience(orchestra.channels.amb, this.settings);
    await orchestra.master.reverb.ready;
    this.orchestra = orchestra;
    this.applyMix();
  }

  async playTrack(index: number): Promise<void> {
    await this.init();
    this.load(((index % SONGS.length) + SONGS.length) % SONGS.length);
    getTransport().start('+0.15');
    this.playing = true;
    this.onChange();
  }

  async toggle(fallbackTrack: number): Promise<void> {
    if (this.playing) this.pause();
    else if (this.loaded) this.play();
    else await this.playTrack(fallbackTrack);
  }

  play(): void {
    if (!this.loaded) return;
    getTransport().start();
    this.playing = true;
    this.onChange();
  }

  pause(): void {
    if (!this.ready) return;
    getTransport().pause();
    window.clearTimeout(this.advanceTimer);
    this.playing = false;
    this.onChange();
  }

  /** Position through the piece, 0..1. */
  get progress(): number {
    if (!this.loaded) return 0;
    return clamp((getTransport().ticks % this.lengthTicks) / this.lengthTicks, 0, 1);
  }

  /** Current bar and beat, counting from 1. */
  get position(): { bar: number; beat: number } {
    const beats = (this.progress * this.lengthTicks) / (this.ready ? getTransport().PPQ : 192);
    return { bar: Math.floor(beats / 4) + 1, beat: Math.floor(beats % 4) + 1 };
  }

  seek(fraction: number): void {
    if (this.loaded) getTransport().ticks = Math.round(clamp(fraction, 0, 0.999) * this.lengthTicks);
  }

  setLoop(): void {
    if (this.loaded) this.applyLoop();
  }

  setTempo(): void {
    if (this.loaded) getTransport().bpm.rampTo(this.song.bpm * this.settings().tempo, 0.5);
  }

  /** Re-composes the current piece after a performance change, keeping your place. */
  rebuild(): void {
    if (!this.loaded) return;
    const transport = getTransport();
    const at = this.progress;
    const wasPlaying = this.playing;
    transport.pause();
    this.schedule();
    transport.ticks = Math.round(at * this.lengthTicks);
    if (wasPlaying) transport.start();
  }

  applyMix(): void {
    const o = this.orchestra;
    if (!o) return;
    const mix = this.settings();
    for (const [id, channel] of Object.entries(o.channels) as Array<[ChannelId, Orchestra['channels'][ChannelId]]>) {
      const s = mix.channels[id];
      channel.volume.rampTo(s.volume, 0.05);
      channel.mute = s.mute;
      channel.solo = s.solo;
    }
    for (const key of Object.keys(mix.master) as MasterKey[]) this.applyMaster(key);
  }

  applyMaster(key: MasterKey): void {
    const o = this.orchestra;
    if (!o) return;
    const v = this.settings().master[key];
    const m = o.master;
    switch (key) {
      case 'volume':
        m.volume.volume.rampTo(v, 0.05);
        break;
      case 'low':
        m.eq.low.value = v;
        break;
      case 'mid':
        m.eq.mid.value = v;
        break;
      case 'high':
        m.eq.high.value = v;
        break;
      case 'warmth':
        m.warmth.frequency.rampTo(v, 0.1);
        break;
      case 'reverb':
        m.reverb.wet.value = v;
        break;
      case 'decay':
        if (m.reverb.decay !== v) m.reverb.decay = v;
        break;
      case 'delay':
        m.delay.wet.value = v;
        break;
      case 'feedback':
        m.delay.feedback.value = v;
        break;
      case 'glue':
        m.comp.threshold.value = v;
        break;
      case 'width':
        m.width.width.value = v;
        break;
    }
  }

  /** Current level of every channel and the master, 0..1. */
  levels(): Partial<Record<ChannelId | 'master', number>> {
    const o = this.orchestra;
    if (!o) return {};
    const read = (value: number | number[]) => (Array.isArray(value) ? (value[0]! + value[1]!) / 2 : value);
    const out: Partial<Record<ChannelId | 'master', number>> = { master: read(o.master.meter.getValue()) };
    for (const [id, meter] of Object.entries(o.meters)) out[id as ChannelId] = read(meter.getValue());
    return out;
  }

  /** Starts recording, or stops and returns the captured mix. */
  async toggleRecording(): Promise<Recording | null> {
    await this.init();
    if (!this.recorder) {
      this.recorder = new Recorder();
      this.orchestra!.master.volume.connect(this.recorder);
    }
    if (!this.recording) {
      await this.recorder.start();
      this.recording = true;
      return null;
    }
    const blob = await this.recorder.stop();
    this.recording = false;
    const extension = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
    return { blob, extension };
  }

  updateAmbience(t: number, scape: SoundScape): void {
    this.ambience?.update(t, scape);
  }

  ring(pan: number, velocity: number): void {
    this.ambience?.ring(this.song, pan, velocity);
  }

  plop(pan: number, velocity: number): void {
    this.ambience?.plop(pan, velocity);
  }

  private load(index: number): void {
    const transport = getTransport();
    transport.stop();
    this.songIndex = index;
    transport.bpm.value = this.song.bpm * this.settings().tempo;
    this.schedule();
    transport.ticks = 0;
    this.loaded = true;
  }

  private schedule(): void {
    const transport = getTransport();
    const voices = this.orchestra!.voices;
    for (const part of this.parts) part.dispose();
    this.parts = [];
    transport.cancel(0);

    const score = composeScore(this.song, this.settings().performance);
    const ppq = transport.PPQ;
    const ticks = (beats: number) => `${Math.round(beats * ppq)}i`;
    this.lengthTicks = Math.round(score.beats * ppq);

    for (const [inst, events] of Object.entries(score.events) as Array<
      [InstrumentId, NonNullable<(typeof score.events)[InstrumentId]>]
    >) {
      let last = 0;
      const play = voices[inst];
      const part = new Part<PartEvent>(
        (time, e) => {
          const mix = this.settings();
          let at = time + (e.velocity < 1 ? Math.random() * mix.performance.humanize * 0.025 : 0);
          if (MONOPHONIC.has(inst)) {
            if (at <= last + 0.003) at = last + 0.003;
            last = at;
          }
          play(
            e.notes.map((n) => n + mix.transpose),
            e.duration,
            at,
            e.velocity,
          );
        },
        events.map((e) => ({ time: ticks(e.beat), notes: e.notes, duration: ticks(e.beats), velocity: e.velocity })),
      );
      part.start(0);
      this.parts.push(part);
    }
    this.applyLoop();
  }

  /** Loops the piece, or schedules the next one at the end. */
  private applyLoop(): void {
    const transport = getTransport();
    transport.loopStart = 0;
    transport.loopEnd = `${this.lengthTicks}i`;
    transport.loop = this.settings().loop;
    transport.clear(this.endEvent);
    window.clearTimeout(this.advanceTimer);
    if (!transport.loop) {
      this.endEvent = transport.schedule((time) => {
        const delay = Math.max(0, (time - now()) * 1000);
        this.advanceTimer = window.setTimeout(() => void this.playTrack(this.songIndex + 1), delay);
      }, `${this.lengthTicks}i`);
    }
  }

  private endEvent = -1;
}
