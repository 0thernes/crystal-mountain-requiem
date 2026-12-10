import { CHANNELS, CHORD_VOICES, MELODY_VOICES, SONGS, type ChannelId, type InstrumentId } from '@cmr/core';
import type { Settings } from '../../app/settings.ts';
import type { AudioEngine, Recording } from '../../audio/AudioEngine.ts';
import { AMBIENCE_KEYS, defaultMix, MASTER_CONTROLS, type MasterKey } from '../../audio/mix.ts';
import { accordion, button, decibels, percent, select, slider, toggle, type Slider } from '../controls.ts';
import { h } from '../dom.ts';
import { icon, setIcon } from '../icons.ts';
import { toast } from '../toasts.ts';

const MASTER_FORMAT: Record<(typeof MASTER_CONTROLS)[MasterKey]['unit'], (v: number) => string> = {
  dB: decibels,
  Hz: (v) => `${(v / 1000).toFixed(1)}k`,
  s: (v) => `${v.toFixed(1)} s`,
  '%': percent,
};

const AMBIENCE_LABELS: Record<(typeof AMBIENCE_KEYS)[number], string> = {
  wind: 'Wind',
  water: 'Water',
  chimes: 'Chimes',
  birds: 'Birds',
  aurora: 'Aurora',
  drone: 'Drone',
  rain: 'Rain',
  jelly: 'Jellies',
  portal: 'Gate hum',
  whoosh: 'Rush',
};

export class MixerPanel {
  private readonly tracks: HTMLButtonElement[] = [];
  private readonly meters = new Map<ChannelId, HTMLElement>();
  private playButton!: HTMLButtonElement;
  private seek!: HTMLInputElement;
  private positionText!: HTMLElement;
  private seeking = false;
  private readonly body: HTMLElement;
  private readonly audio: AudioEngine;
  private readonly settings: () => Settings;
  private readonly save: () => void;

  constructor(body: HTMLElement, audio: AudioEngine, settings: () => Settings, save: () => void) {
    this.body = body;
    this.audio = audio;
    this.settings = settings;
    this.save = save;
    this.render();
  }

  private render(): void {
    this.tracks.length = 0;
    this.meters.clear();
    this.body.replaceChildren(
      accordion('mixer-sections', [
        { title: 'Programme', body: this.programme(), open: true },
        { title: 'Channels', body: this.channels() },
        { title: 'Master and space', body: this.master() },
        { title: 'Performance', body: this.performance() },
        { title: 'Record the mix', body: this.record() },
        { title: 'Ambience', body: this.ambience() },
      ]),
    );
    this.sync();
  }

  /** Reflects the current track and play state. */
  sync(): void {
    this.tracks.forEach((b, i) => {
      const current = i === this.audio.songIndex && this.audio.ready;
      b.classList.toggle('active', current);
      b.setAttribute('aria-current', String(current));
    });
    setIcon(this.playButton, this.audio.playing ? 'pause' : 'play');
    this.playButton.setAttribute('aria-label', this.audio.playing ? 'Pause' : 'Play');
  }

  /** Meters and the seek bar; call while the panel is open. */
  tick(): void {
    const levels = this.audio.levels();
    for (const [id, bar] of this.meters) bar.style.transform = `scaleX(${Math.min(1, Math.sqrt(levels[id] ?? 0))})`;
    if (!this.seeking) this.seek.value = String(Math.round(this.audio.progress * 1000));
    const { bar, beat } = this.audio.position;
    this.positionText.textContent = `Bar ${bar}, beat ${beat}`;
  }

  private programme(): Node[] {
    const list = h(
      'div',
      { class: 'list-group list-group-flush tracks' },
      ...SONGS.map((song, i) => {
        const item = h(
          'button',
          {
            type: 'button',
            class: 'list-group-item list-group-item-action d-flex gap-2 align-items-baseline',
            on: { click: () => void this.audio.playTrack(i) },
          },
          h('span', { class: 'track-number' }, i + 1),
          h(
            'span',
            { class: 'flex-grow-1' },
            h('span', { class: 'track-name d-block' }, song.title),
            h('small', { class: 'text-secondary' }, song.subtitle),
          ),
          h('small', { class: 'text-secondary text-nowrap' }, `${song.bpm} bpm`),
        );
        this.tracks.push(item);
        return item;
      }),
    );
    const transportButton = (label: string, name: 'skipStart' | 'play' | 'skipEnd', action: () => void) =>
      h(
        'button',
        { type: 'button', class: 'btn btn-outline-light', attrs: { 'aria-label': label }, on: { click: action } },
        icon(name),
      );
    this.playButton = transportButton('Play', 'play', () => void this.audio.toggle(this.audio.songIndex));
    this.seek = h('input', {
      class: 'form-range',
      attrs: { type: 'range', min: '0', max: '1000', 'aria-label': 'Position in the piece' },
    });
    this.seek.addEventListener('input', () => {
      this.seeking = true;
      this.audio.seek(Number(this.seek.value) / 1000);
    });
    this.seek.addEventListener('change', () => (this.seeking = false));
    this.positionText = h('span', { class: 'small text-secondary' }, 'Bar 1, beat 1');
    const loop = toggle('mix-loop', 'Repeat this piece', this.settings().mix.loop, (on) => {
      this.settings().mix.loop = on;
      this.audio.setLoop();
      this.save();
    });
    return [
      list,
      h(
        'div',
        { class: 'd-flex align-items-center gap-3 mt-3' },
        h(
          'div',
          { class: 'btn-group btn-group-sm', attrs: { role: 'group', 'aria-label': 'Transport' } },
          transportButton('Previous piece', 'skipStart', () => void this.audio.playTrack(this.audio.songIndex - 1)),
          this.playButton,
          transportButton('Next piece', 'skipEnd', () => void this.audio.playTrack(this.audio.songIndex + 1)),
        ),
        loop.root,
      ),
      this.seek,
      this.positionText,
    ];
  }

  private channels(): Node[] {
    return CHANNELS.map((c) => {
      const setting = () => this.settings().mix.channels[c.id];
      const apply = () => {
        this.audio.applyMix();
        this.save();
      };
      const fader = h('input', {
        class: 'form-range',
        attrs: { type: 'range', min: '-40', max: '6', step: '0.5', 'aria-label': `${c.name} level` },
        value: String(setting().volume),
        on: {
          input: () => {
            setting().volume = Number(fader.value);
            apply();
          },
        },
      });
      const meter = h('span', { class: 'meter-bar' });
      this.meters.set(c.id, meter);
      const pressable = (text: string, key: 'mute' | 'solo', label: string) => {
        const b = h(
          'button',
          {
            type: 'button',
            class: `btn btn-sm btn-outline-${key === 'mute' ? 'warning' : 'info'}${setting()[key] ? ' active' : ''}`,
            attrs: { 'aria-pressed': String(setting()[key]), 'aria-label': `${label} ${c.name}` },
            on: {
              click: () => {
                setting()[key] = !setting()[key];
                b.classList.toggle('active', setting()[key]);
                b.setAttribute('aria-pressed', String(setting()[key]));
                apply();
              },
            },
          },
          text,
        );
        return b;
      };
      return h(
        'div',
        { class: 'channel' },
        h('span', { class: 'channel-name' }, c.name),
        h('div', { class: 'channel-fader' }, fader, h('span', { class: 'meter', attrs: { 'aria-hidden': 'true' } }, meter)),
        pressable('M', 'mute', 'Mute'),
        pressable('S', 'solo', 'Solo'),
      );
    });
  }

  private master(): Node[] {
    return (Object.keys(MASTER_CONTROLS) as MasterKey[]).map((key) => {
      const spec = MASTER_CONTROLS[key];
      const update = (v: number) => {
        this.settings().mix.master[key] = v;
        this.audio.applyMaster(key);
        this.save();
      };
      return slider({
        id: `master-${key}`,
        label: spec.label,
        min: spec.min,
        max: spec.max,
        step: spec.step,
        value: this.settings().mix.master[key],
        format: MASTER_FORMAT[spec.unit],
        // Changing the hall size regenerates the reverb, so apply it on release.
        ...(key === 'decay' ? { onChange: update } : { onInput: update }),
      }).root;
    });
  }

  private performance(): Node[] {
    const mix = () => this.settings().mix;
    const rebuild = () => {
      this.audio.rebuild();
      this.save();
    };
    const sliders: [Slider, Slider, Slider, Slider] = [
      slider({
        id: 'perf-tempo',
        label: 'Tempo',
        min: 0.6,
        max: 1.5,
        step: 0.01,
        value: mix().tempo,
        format: (v) => `×${v.toFixed(2)}`,
        onInput: (v) => {
          mix().tempo = v;
          this.audio.setTempo();
          this.save();
        },
      }),
      slider({
        id: 'perf-transpose',
        label: 'Transpose',
        min: -7,
        max: 7,
        step: 1,
        value: mix().transpose,
        format: (v) => `${v > 0 ? '+' : ''}${v} st`,
        onInput: (v) => {
          mix().transpose = v;
          this.save();
        },
      }),
      slider({
        id: 'perf-humanize',
        label: 'Humanize',
        min: 0,
        max: 1,
        step: 0.01,
        value: mix().performance.humanize,
        format: percent,
        onChange: (v) => {
          mix().performance.humanize = v;
          rebuild();
        },
      }),
      slider({
        id: 'perf-expression',
        label: 'Expression',
        min: 0,
        max: 1,
        step: 0.01,
        value: mix().performance.expression,
        format: percent,
        onChange: (v) => {
          mix().performance.expression = v;
          rebuild();
        },
      }),
    ];
    const voice = (id: string, label: string, options: typeof MELODY_VOICES, key: 'melodyVoice' | 'chordVoice') =>
      select(id, label, [['', 'As written'], ...options], mix().performance[key] ?? '', (v) => {
        mix().performance[key] = (v || null) as InstrumentId | null;
        rebuild();
      });
    const melody = voice('perf-melody', 'Melody voice', MELODY_VOICES, 'melodyVoice');
    const chords = voice('perf-chords', 'Chord voice', CHORD_VOICES, 'chordVoice');
    return [
      ...sliders.map((s) => s.root),
      melody.root,
      chords.root,
      h(
        'div',
        { class: 'd-flex flex-wrap gap-2 mt-2' },
        button('Quantum variation', () => {
          mix().performance.variation = Math.floor(Math.random() * 99999);
          rebuild();
          toast('A new variation of the same piece');
        }),
        button('Reset performance', () => {
          const fresh = defaultMix();
          Object.assign(mix(), { tempo: fresh.tempo, transpose: fresh.transpose, performance: fresh.performance });
          // Update the controls in place: rebuilding the panel would close it and lose the record button's state.
          const [tempo, transpose, humanize, expression] = sliders;
          tempo.set(fresh.tempo);
          transpose.set(fresh.transpose);
          humanize.set(fresh.performance.humanize);
          expression.set(fresh.performance.expression);
          melody.element.value = chords.element.value = '';
          this.audio.setTempo();
          rebuild();
        }),
      ),
    ];
  }

  private record(): Node[] {
    const output = h('div', { class: 'recording mt-2' });
    let url: string | null = null;
    const control = h(
      'button',
      {
        type: 'button',
        class: 'btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-2',
        on: {
          click: async () => {
            control.disabled = true;
            try {
              const result = await this.audio.toggleRecording();
              control.replaceChildren(
                icon(this.audio.recording ? 'stop' : 'record'),
                this.audio.recording ? 'Stop recording' : 'Record',
              );
              control.classList.toggle('active', this.audio.recording);
              if (result) {
                if (url) URL.revokeObjectURL(url);
                url = this.showRecording(output, result);
              } else toast('Recording the master mix');
            } catch (error) {
              toast(error instanceof Error ? error.message : 'Recording is not available in this browser.', 'error');
            } finally {
              control.disabled = false;
            }
          },
        },
      },
      icon('record'),
      'Record',
    );
    return [h('p', { class: 'small text-secondary' }, 'Captures music and ambience from the master bus.'), control, output];
  }

  private showRecording(output: HTMLElement, { blob, extension }: Recording): string {
    const url = URL.createObjectURL(blob);
    const name = `crystal-mountain-${this.audio.song.id}.${extension}`;
    output.replaceChildren(
      h('audio', { controls: true, src: url, class: 'w-100' }),
      h('a', { class: 'btn btn-sm btn-outline-light mt-2', href: url, download: name }, 'Save recording'),
    );
    return url;
  }

  private ambience(): Node[] {
    const mix = () => this.settings().mix;
    const buttons = AMBIENCE_KEYS.map((key) => {
      const b = h(
        'button',
        {
          type: 'button',
          class: `btn btn-sm btn-outline-info${mix().ambience[key] ? ' active' : ''}`,
          attrs: { 'aria-pressed': String(mix().ambience[key]) },
          on: {
            click: () => {
              mix().ambience[key] = !mix().ambience[key];
              b.classList.toggle('active', mix().ambience[key]);
              b.setAttribute('aria-pressed', String(mix().ambience[key]));
              this.save();
            },
          },
        },
        AMBIENCE_LABELS[key],
      );
      return b;
    });
    return [
      h('div', { class: 'd-flex flex-wrap gap-1' }, ...buttons),
      slider({
        id: 'ambience-level',
        label: 'Level',
        min: 0,
        max: 1.5,
        step: 0.01,
        value: mix().ambienceLevel,
        format: percent,
        onInput: (v) => {
          mix().ambienceLevel = v;
          this.save();
        },
      }).root,
      h('p', { class: 'small text-secondary mb-0' }, 'Tap or fly close to a crystal to ring it in the key of the current piece.'),
    ];
  }
}
