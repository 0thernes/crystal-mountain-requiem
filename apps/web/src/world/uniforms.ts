import { WORLD } from '@cmr/core';
import { Color, type IUniform, type Texture, Vector2, Vector3, Vector4 } from 'three';

/** One set of uniforms shared by every material, updated once per frame. */
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new Vector3(0.3, 0.6, 0.4) },
  uMoonDir: { value: new Vector3(-0.3, 0.5, -0.4) },
  uDay: { value: 0.5 },
  uAurora: { value: 0.5 },
  uNebula: { value: 1 },
  uGlitch: { value: 0 },
  uPlayer: { value: new Vector3() },
  uCamPos: { value: new Vector3() },
  uCamDir: { value: new Vector3(0, 0, -1) },
  uFogColor: { value: new Color(0x0a0616) },
  uFogDensity: { value: 0.0042 },
  uWater: { value: 6 },
  uWind: { value: 0.45 },
  /** Wind integrated over time, so changing the wind never teleports what it carries. */
  uWindTravel: { value: 0 },
  /** Drawing-buffer height over 900, so point sprites keep their size at any resolution. */
  uPointScale: { value: 1 },
  uVein: { value: 1 },
  uLey: { value: 1 },
  uMist: { value: 1 },
  uRelief: { value: 1 },
  uSnowLine: { value: 34 },
  uTint: { value: new Vector3(1, 1, 1) },
  uRain: { value: 0 },
  uLeyA: { value: [new Vector2(), new Vector2(), new Vector2()] },
  uLeyB: { value: [new Vector2(), new Vector2(), new Vector2()] },
  uHeightMap: { value: null as Texture | null },
  uHMin: { value: 0 },
  uHMax: { value: 1 },
  uWorldSize: { value: WORLD.size },
  uSkyLight: { value: new Color(0x334466) },
  /** xyz = last resonance point, w = time it rang. */
  uPing: { value: new Vector4(0, -999, 0, -100) },
};

export function shareUniforms(target: { uniforms: Record<string, IUniform> }, extra: Record<string, IUniform> = {}): void {
  Object.assign(target.uniforms, U, extra);
}
