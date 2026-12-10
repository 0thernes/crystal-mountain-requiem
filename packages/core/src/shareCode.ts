import { PARAM_KEYS, sanitizeParams, type WorldParams } from './params.ts';
import { DEFAULT_PRESET, findPreset } from './presets.ts';
import { cleanText } from './text.ts';

/** A world that can be rebuilt exactly: which preset it came from, its name and every parameter. */
export interface WorldBuild {
  presetId: string;
  name: string;
  params: WorldParams;
}

const PREFIX = 'CMR1.';

/** Self-contained code: no server needed to share a world. */
export function encodeBuild(build: WorldBuild): string {
  const values = PARAM_KEYS.map((k) => Math.round(build.params[k] * 10000) / 10000);
  const json = JSON.stringify([build.presetId, build.name, values]);
  return PREFIX + toBase64Url(new TextEncoder().encode(json));
}

export function decodeBuild(code: string): WorldBuild {
  const trimmed = code.trim();
  if (!trimmed.startsWith(PREFIX) || trimmed.length > 600) throw new Error('That is not a Crystal Mountain share code.');
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(fromBase64Url(trimmed.slice(PREFIX.length))));
  } catch {
    throw new Error('That share code is damaged. Copy the whole code and try again.');
  }
  if (!Array.isArray(data) || data.length !== 3 || !Array.isArray(data[2])) {
    throw new Error('That share code is damaged. Copy the whole code and try again.');
  }
  const [presetId, name, values] = data as [unknown, unknown, unknown[]];
  const preset = (typeof presetId === 'string' ? findPreset(presetId) : undefined) ?? DEFAULT_PRESET;
  const params = Object.fromEntries(PARAM_KEYS.map((k, i) => [k, values[i]]));
  return {
    presetId: preset.id,
    name: cleanText(name, 40) || preset.name,
    params: sanitizeParams(params, preset.params),
  };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
