import {
  isGroundSuitable,
  type ColliderGrid,
  type GroundRules,
  type Heightfield,
  type Random,
  type WorldParams,
} from '@cmr/core';
import type { Scene } from 'three';
import type { Tier } from '../engine/quality.ts';

/** Everything a builder needs to populate one world. */
export interface BuildContext {
  scene: Scene;
  hf: Heightfield;
  params: WorldParams;
  tier: Tier;
  snowLine: number;
  colliders: ColliderGrid;
  rnd: Random;
  progress: (message: string) => void;
}

export const groundOk = (ctx: BuildContext, x: number, z: number, rules: Partial<GroundRules> = {}): boolean =>
  isGroundSuitable(ctx.hf, x, z, { waterLevel: ctx.params.water, snowLine: ctx.snowLine, ...rules });

/** Lets the browser paint between heavy build steps. */
export const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
