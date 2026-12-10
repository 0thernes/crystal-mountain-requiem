import {
  decodeBuild,
  encodeBuild,
  LIMITS,
  PARAM_SPECS,
  PRESETS,
  REBUILD_KEYS,
  type BuildRecord,
  type ParamKey,
  type WorldBuild,
  type WorldParams,
} from '@cmr/core';
import { LENS_CONTROLS, type LensKey, type Settings } from '../../app/settings.ts';
import { api } from '../../net/api.ts';
import { accordion, button, clockTime, percent, select, slider, toggle, type Slider } from '../controls.ts';
import { h } from '../dom.ts';
import { icon } from '../icons.ts';
import { toast } from '../toasts.ts';

export interface WorldPanelHost {
  build(): WorldBuild;
  setParam(key: ParamKey, value: number): void;
  loadBuild(build: WorldBuild): void;
  rebuild(): void;
  settings(): Settings;
  save(): void;
  setQuality(quality: Settings['quality']): void;
  applyLens(): void;
  applyComfort(): void;
}

const FORMAT: Partial<Record<ParamKey, (v: number) => string>> = {
  time: clockTime,
  daySpeed: (v) => (v === 0 ? 'frozen' : `${Math.round(24 / v)} min`),
  fog: (v) => (v * 1000).toFixed(1),
  water: (v) => `${v.toFixed(1)} m`,
};

const LENS_FORMAT: Partial<Record<LensKey, (v: number) => string>> = {
  grain: (v) => (v * 100).toFixed(1),
  aberration: (v) => v.toFixed(1),
  exposure: (v) => v.toFixed(2),
  fov: (v) => `${v}°`,
};

const GROUPS: Array<[string, ParamKey[], boolean]> = [
  ['Atmosphere', ['time', 'daySpeed', 'fog', 'aurora', 'wind', 'rain', 'glitch', 'water'], false],
  ['Light and ground', ['vein', 'ley', 'mist', 'relief'], false],
  ['Life', ['flora', 'fauna'], false],
];

export class WorldPanel {
  private readonly sliders = new Map<ParamKey, Slider>();
  private readonly presetButtons = new Map<string, HTMLButtonElement>();
  private library!: HTMLElement;
  private shareField!: HTMLInputElement;
  private nameField!: HTMLInputElement;
  private qualitySelect!: HTMLSelectElement;
  private readonly host: WorldPanelHost;

  constructor(body: HTMLElement, host: WorldPanelHost) {
    this.host = host;
    body.replaceChildren(
      accordion('world-sections', [
        { title: 'Builds', body: this.builds(), open: true },
        ...GROUPS.map(([title, keys]) => ({ title, body: this.params(keys, title === 'Life') })),
        { title: 'Share and save', body: this.share() },
        { title: 'Lens', body: this.lens() },
        { title: 'Quality and comfort', body: this.comfort() },
      ]),
    );
    this.sync();
  }

  /** Reflects the current build in every control. */
  sync(): void {
    const build = this.host.build();
    for (const [key, s] of this.sliders) s.set(build.params[key]);
    for (const [id, b] of this.presetButtons) {
      b.classList.toggle('active', id === build.presetId);
      b.setAttribute('aria-pressed', String(id === build.presetId));
    }
    this.shareField.value = encodeBuild(build);
    this.nameField.value = build.name;
    this.qualitySelect.value = String(this.host.settings().quality);
  }

  /** Keeps the clock slider moving during the day cycle. */
  syncTime(params: WorldParams): void {
    const time = this.sliders.get('time');
    if (time && document.activeElement !== time.input) time.set(params.time);
  }

  async refreshLibrary(): Promise<void> {
    try {
      const builds = await api.listBuilds();
      this.library.replaceChildren(
        ...(builds.length
          ? builds.map((b) => this.libraryItem(b))
          : [h('p', { class: 'small text-secondary mb-0' }, 'No saved worlds yet. Save the current one above.')]),
      );
    } catch (error) {
      this.library.replaceChildren(
        h('p', { class: 'small text-secondary mb-0' }, error instanceof Error ? error.message : String(error)),
      );
    }
  }

  private builds(): Node[] {
    const cards = PRESETS.map((p) => {
      const b = h(
        'button',
        {
          type: 'button',
          class: 'preset h-100 w-100 text-start',
          on: { click: () => this.host.loadBuild({ presetId: p.id, name: p.name, params: { ...p.params } }) },
        },
        h('span', { class: 'preset-name d-block' }, p.name),
        h('span', { class: 'preset-description' }, p.description),
      );
      this.presetButtons.set(p.id, b);
      return h('div', { class: 'col' }, b);
    });
    return [
      h('div', { class: 'row row-cols-2 g-2' }, ...cards),
      h(
        'div',
        { class: 'd-flex gap-2 mt-3' },
        button('Reseed the mountain', () => {
          const build = this.host.build();
          const base = build.name.replace(/ \(reseeded\)$/, '');
          this.host.loadBuild({
            ...build,
            name: `${base} (reseeded)`.slice(0, LIMITS.buildName),
            params: { ...build.params, seed: Math.floor(Math.random() * 100000) },
          });
        }),
      ),
      h('p', { class: 'small text-secondary mt-2 mb-0' }, 'Fly through the gate to move to the next build.'),
    ];
  }

  private params(keys: ParamKey[], withRebuild: boolean): Node[] {
    const rows: Node[] = keys.map((key) => {
      const spec = PARAM_SPECS[key];
      const s = slider({
        id: `param-${key}`,
        label: spec.label,
        min: spec.min,
        max: spec.max,
        step: spec.step,
        value: this.host.build().params[key],
        format: FORMAT[key] ?? percent,
        onInput: (v) => {
          this.host.setParam(key, v);
          this.shareField.value = encodeBuild(this.host.build());
        },
      });
      this.sliders.set(key, s);
      return s.root;
    });
    if (withRebuild && keys.some((k) => REBUILD_KEYS.has(k))) {
      rows.push(button('Rebuild to apply', () => this.host.rebuild()));
    }
    return rows;
  }

  private share(): Node[] {
    this.shareField = h('input', {
      class: 'form-control form-control-sm font-monospace',
      readOnly: true,
      attrs: { 'aria-label': 'Share code' },
    });
    const copyText = async (text: string, done: string) => {
      try {
        await navigator.clipboard.writeText(text);
        toast(done);
      } catch {
        // No clipboard access (plain HTTP on a LAN, say): select the text for a manual copy.
        this.shareField.value = text;
        this.shareField.select();
        toast('Press Ctrl+C to copy the selected text');
      }
    };
    const copy = h(
      'button',
      {
        type: 'button',
        class: 'btn btn-sm btn-outline-light',
        attrs: { 'aria-label': 'Copy share code' },
        on: {
          click: () => {
            this.shareField.value = encodeBuild(this.host.build());
            void copyText(this.shareField.value, 'Share code copied');
          },
        },
      },
      icon('clipboard'),
    );
    const copyLink = button('Copy link', () => {
      void copyText(`${location.origin}${location.pathname}#${encodeBuild(this.host.build())}`, 'Link copied');
    });
    const codeInput = h('input', {
      class: 'form-control form-control-sm',
      placeholder: 'Paste a share code',
      attrs: { 'aria-label': 'Share code to load' },
    });
    const load = () => {
      try {
        this.host.loadBuild(decodeBuild(codeInput.value));
        codeInput.value = '';
      } catch (error) {
        toast(error instanceof Error ? error.message : String(error), 'error');
      }
    };
    codeInput.addEventListener('keydown', (e) => e.key === 'Enter' && load());
    this.nameField = h('input', {
      class: 'form-control form-control-sm',
      maxLength: LIMITS.buildName,
      attrs: { 'aria-label': 'Name for this world' },
    });
    const save = button('Save', () => void this.saveToLibrary(), 'primary');
    this.library = h('div', { class: 'library mt-2' });
    return [
      h('div', { class: 'input-group input-group-sm mb-2' }, this.shareField, copy, copyLink),
      h('div', { class: 'input-group input-group-sm mb-3' }, codeInput, button('Load', load)),
      h('div', { class: 'input-group input-group-sm' }, this.nameField, save),
      this.library,
    ];
  }

  private async saveToLibrary(): Promise<void> {
    const name = this.nameField.value.trim();
    if (!name) {
      toast('Give the world a name first', 'error');
      return;
    }
    try {
      const saved = await api.saveBuild({ ...this.host.build(), name });
      this.host.settings().tokens[saved.id] = saved.deleteToken;
      this.host.save();
      toast(`Saved "${saved.name}"`);
      await this.refreshLibrary();
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), 'error');
    }
  }

  private libraryItem(build: BuildRecord): HTMLElement {
    const token = this.host.settings().tokens[build.id];
    return h(
      'div',
      { class: 'd-flex align-items-center gap-2 py-1' },
      h('span', { class: 'flex-grow-1 text-truncate' }, build.name),
      button('Load', () => this.host.loadBuild({ presetId: build.presetId, name: build.name, params: build.params })),
      token
        ? h(
            'button',
            {
              type: 'button',
              class: 'btn btn-sm btn-outline-danger',
              attrs: { 'aria-label': `Delete ${build.name}` },
              on: {
                click: async () => {
                  try {
                    await api.deleteBuild(build.id, token);
                    delete this.host.settings().tokens[build.id];
                    this.host.save();
                    await this.refreshLibrary();
                  } catch (error) {
                    toast(error instanceof Error ? error.message : String(error), 'error');
                  }
                },
              },
            },
            icon('trash'),
          )
        : null,
    );
  }

  private lens(): Node[] {
    return (Object.keys(LENS_CONTROLS) as LensKey[]).map((key) => {
      const spec = LENS_CONTROLS[key];
      return slider({
        id: `lens-${key}`,
        label: spec.label,
        min: spec.min,
        max: spec.max,
        step: spec.step,
        value: this.host.settings().lens[key],
        format: LENS_FORMAT[key] ?? percent,
        onInput: (v) => {
          this.host.settings().lens[key] = v;
          this.host.applyLens();
          this.host.save();
        },
      }).root;
    });
  }

  private comfort(): Node[] {
    const quality = select(
      'quality',
      'Quality',
      [
        ['auto', 'Automatic'],
        ['0', 'Ultra'],
        ['1', 'High'],
        ['2', 'Balanced'],
        ['3', 'Mobile'],
      ],
      String(this.host.settings().quality),
      (v) => this.host.setQuality(v === 'auto' ? 'auto' : (Number(v) as Settings['quality'])),
    );
    this.qualitySelect = quality.element;
    const comfort = (id: string, label: string, key: 'reduceFlashing' | 'reduceMotion') =>
      toggle(id, label, this.host.settings()[key], (on) => {
        this.host.settings()[key] = on;
        this.host.applyComfort();
        this.host.save();
      }).root;
    return [
      quality.root,
      h('p', { class: 'small text-secondary' }, 'Automatic trades resolution first, then detail, to hold a smooth frame rate.'),
      comfort('reduce-flashing', 'Reduce flashing (calms the storm glitch)', 'reduceFlashing'),
      comfort('reduce-motion', 'Reduce motion', 'reduceMotion'),
    ];
  }
}
