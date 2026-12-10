import { clamp, emptyProgress, isDiscoveryId, sanitizeProgress, type DiscoveryId, type JournalProgress } from '@cmr/core';
import { defaultMix, sanitizeMix, type MixSettings } from '../audio/mix.ts';
import type { TierIndex } from '../engine/quality.ts';
import type { ViewMode } from '../player/camera.ts';
import type { MoveMode } from '../player/Player.ts';

export const LENS_CONTROLS = {
  bloom: { label: 'Bloom', min: 0, max: 2, step: 0.01, value: 0.38 },
  rays: { label: 'God rays', min: 0, max: 2, step: 0.01, value: 0.7 },
  grain: { label: 'Film grain', min: 0, max: 0.12, step: 0.001, value: 0.035 },
  aberration: { label: 'Aberration', min: 0, max: 3, step: 0.05, value: 0.6 },
  vignette: { label: 'Vignette', min: 0, max: 1.5, step: 0.01, value: 0.8 },
  exposure: { label: 'Exposure', min: 0.4, max: 2, step: 0.01, value: 0.9 },
  fov: { label: 'Field of view', min: 40, max: 100, step: 1, value: 66 },
} as const;

export type LensKey = keyof typeof LENS_CONTROLS;

export interface Settings {
  quality: 'auto' | TierIndex;
  music: boolean;
  ambience: boolean;
  view: ViewMode;
  moveMode: MoveMode;
  reduceFlashing: boolean;
  reduceMotion: boolean;
  lens: Record<LensKey, number>;
  mix: MixSettings;
  playerId: string;
  journal: JournalProgress;
  waypoint: DiscoveryId | null;
  /** Delete tokens for worlds and photos saved from this browser. */
  tokens: Record<string, string>;
}

const KEY = 'cmr:settings';

/** RFC 4122 v4. `crypto.randomUUID` is missing on plain-HTTP LAN origins. */
function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function defaultSettings(): Settings {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    quality: 'auto',
    music: true,
    ambience: true,
    view: 'first',
    moveMode: 'fly',
    reduceFlashing: calm,
    reduceMotion: calm,
    lens: Object.fromEntries(Object.entries(LENS_CONTROLS).map(([k, c]) => [k, c.value])) as Settings['lens'],
    mix: defaultMix(),
    playerId: uuid(),
    journal: emptyProgress(),
    waypoint: null,
    tokens: {},
  };
}

export function loadSettings(): Settings {
  const out = defaultSettings();
  let saved: Record<string, unknown>;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
  } catch {
    return out;
  }
  if (saved === null || typeof saved !== 'object') return out;
  if (saved.quality === 'auto' || [0, 1, 2, 3].includes(saved.quality as number))
    out.quality = saved.quality as Settings['quality'];
  for (const k of ['music', 'ambience', 'reduceFlashing', 'reduceMotion'] as const) {
    if (typeof saved[k] === 'boolean') out[k] = saved[k] as boolean;
  }
  if (saved.view === 'third') out.view = 'third';
  if (saved.moveMode === 'walk') out.moveMode = 'walk';
  const lens = (saved.lens ?? {}) as Record<string, unknown>;
  for (const [k, spec] of Object.entries(LENS_CONTROLS)) {
    const v = lens[k];
    if (typeof v === 'number' && Number.isFinite(v)) out.lens[k as LensKey] = clamp(v, spec.min, spec.max);
  }
  out.mix = sanitizeMix(saved.mix);
  if (typeof saved.playerId === 'string' && /^[0-9a-f-]{36}$/i.test(saved.playerId)) out.playerId = saved.playerId;
  out.journal = sanitizeProgress(saved.journal);
  if (isDiscoveryId(saved.waypoint)) out.waypoint = saved.waypoint;
  if (typeof saved.tokens === 'object' && saved.tokens !== null) {
    out.tokens = Object.fromEntries(Object.entries(saved.tokens).filter((e): e is [string, string] => typeof e[1] === 'string'));
  }
  return out;
}

/** Persists settings shortly after the last change, and again if the page closes first. */
export function createSaver(settings: () => Settings): () => void {
  let timer: number | undefined;
  const flush = () => {
    window.clearTimeout(timer);
    timer = undefined;
    try {
      localStorage.setItem(KEY, JSON.stringify(settings()));
    } catch {
      // Private browsing or full storage: the game still runs, settings just are not kept.
    }
  };
  window.addEventListener('pagehide', () => timer !== undefined && flush());
  return () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(flush, 400);
  };
}
