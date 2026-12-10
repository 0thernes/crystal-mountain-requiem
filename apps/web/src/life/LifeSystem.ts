import { sampleHeight, WORLD } from '@cmr/core';
import type { InstancedMesh } from 'three';
import { type Object3D, type Scene, Vector3 } from 'three';
import { disposeObject } from '../engine/dispose.ts';
import { groundOk, nextFrame, type BuildContext } from '../world/context.ts';
import { Flock } from './flock.ts';
import { createFlowers, createMushrooms } from './flora.ts';
import { createGrass } from './grass.ts';
import { Jellies } from './jellies.ts';
import { createSprites } from './sprites.ts';
import { Stag } from './stags.ts';
import { createForest } from './trees.ts';

/** Everything that grows or moves on the mountain. */
export class LifeSystem {
  jellies: Jellies | null = null;
  stags: Stag[] = [];
  private flocks: Flock[] = [];
  private grass: InstancedMesh | null = null;
  private objects: Object3D[] = [];
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  dispose(): void {
    for (const o of this.objects) disposeObject(this.scene, o);
    this.objects = [];
    this.flocks = [];
    this.stags = [];
    this.jellies = null;
    this.grass = null;
  }

  async build(ctx: BuildContext): Promise<void> {
    this.dispose();
    const { tier, params, hf } = ctx;
    const flora = (n: number) => Math.round(n * params.flora);
    const fauna = (n: number) => Math.round(n * params.fauna);

    ctx.progress('Seeding grass');
    this.grass = this.keep(createGrass(ctx, flora(tier.grass)));
    await nextFrame();
    ctx.progress('Growing the crystal forests');
    this.keep(createForest(ctx, flora(tier.trees)));
    await nextFrame();
    ctx.progress('Lighting the mushroom hollows');
    const mushrooms = createMushrooms(ctx, flora(tier.mushrooms));
    this.keep(mushrooms.mesh);
    this.keep(createFlowers(ctx, flora(tier.flowers)));
    await nextFrame();
    ctx.progress('Breathing mist and spores');
    this.addParticles(ctx, mushrooms.lights);
    await nextFrame();
    ctx.progress('Releasing the flocks');
    for (const [x, z] of [
      [30, -30],
      [-60, 30],
      [60, 80],
    ] as const) {
      const home = new Vector3(x, Math.max(sampleHeight(hf, x, z), params.water) + 22, z);
      const flock = new Flock(fauna(tier.flock), home, ctx.rnd, hf, params.water);
      this.flocks.push(flock);
      this.keep(flock.mesh);
    }
    this.jellies = new Jellies(ctx, fauna(tier.jellies));
    this.keep(this.jellies.mesh);
    this.keep(this.jellies.lines);
    for (let i = 0; i < fauna(tier.stags); i++) {
      for (let tries = 0; tries < 60; tries++) {
        const x = (ctx.rnd() * 2 - 1) * 150;
        const z = (ctx.rnd() * 2 - 1) * 150;
        if (!groundOk(ctx, x, z, { minNormalY: 0.7, minAboveWater: 1 })) continue;
        const stag = new Stag(ctx, x, z);
        this.stags.push(stag);
        this.keep(stag.object);
        break;
      }
    }
  }

  update(dt: number, t: number, player: Vector3, playerSpeed: number): void {
    for (const f of this.flocks) f.update(dt, t, player);
    this.jellies?.update(t);
    for (const s of this.stags) s.update(dt, t, player, playerSpeed);
  }

  /** Thin the grass when adaptive quality steps down, without drawing unplaced instances. */
  setGrassFraction(fraction: number): void {
    if (this.grass) this.grass.count = Math.floor((this.grass.userData.placed as number) * Math.min(1, fraction));
  }

  private addParticles(ctx: BuildContext, mushroomLights: Array<[number, number, number]>): void {
    const { tier, params, hf } = ctx;
    const ground = (x: number, z: number) => sampleHeight(hf, x, z);
    const anywhere = () => (ctx.rnd() * 2 - 1) * WORLD.bound;
    this.keep(
      createSprites({
        count: Math.round(tier.spores * params.flora),
        seed: 5,
        size: [0.06, 0.28],
        sizePow: 2,
        color: 0x7fb4ff,
        color2: 0xf0d28a,
        additive: true,
        opacity: 0.85,
        drift: [0.8, 0.5, 0.8],
        windAmount: 0.8,
        twinkle: 0.9,
        useFog: true,
        soft: 1.6,
        place: (_, r) => {
          const x = (r() * 2 - 1) * WORLD.bound,
            z = (r() * 2 - 1) * WORLD.bound;
          return [x, ground(x, z) + 0.5 + r() ** 2 * 14, z];
        },
      }),
    );
    this.keep(
      createSprites({
        count: tier.mist,
        seed: 9,
        size: [16, 44],
        color: 0x223355,
        opacity: 0.075,
        drift: [3, 0.6, 3],
        windAmount: 0.35,
        twinkle: 0.2,
        fogTint: true,
        soft: 0.55,
        order: 6,
        place: (_, r) => {
          let x = 0,
            z = 0,
            y = 0;
          for (let tries = 0; tries < 30; tries++) {
            x = (r() * 2 - 1) * WORLD.bound;
            z = (r() * 2 - 1) * WORLD.bound;
            y = ground(x, z);
            if (y <= params.water + 14) break;
          }
          return [x, Math.max(y, params.water) + 2 + r() * 5, z];
        },
      }),
    );
    const fallback: [number, number, number] = [anywhere(), ground(0, 0) + 2, anywhere()];
    this.keep(
      createSprites({
        count: Math.round(tier.fireflies * params.flora),
        seed: 13,
        size: [0.09, 0.26],
        color: 0xf0d28a,
        color2: 0x9fd0ff,
        additive: true,
        drift: [1.6, 0.9, 1.6],
        twinkle: 1,
        useFog: true,
        soft: 1.3,
        pulse: 0.3,
        place: (_, r) => {
          const m = mushroomLights[Math.floor(r() * mushroomLights.length)] ?? fallback;
          return [m[0] + (r() - 0.5) * 6, m[1] + r() * 3, m[2] + (r() - 0.5) * 6];
        },
      }),
    );
    this.keep(
      createSprites({
        count: tier.dust,
        seed: 21,
        size: [0.1, 0.4],
        sizePow: 2.5,
        color: 0xaa77ff,
        color2: 0x88ccff,
        additive: true,
        opacity: 0.6,
        drift: [1.2, 1, 1.2],
        windAmount: 0.3,
        twinkle: 0.8,
        useFog: true,
        soft: 1.8,
        place: (_, r) => [(r() * 2 - 1) * WORLD.half, 40 + r() * 80, (r() * 2 - 1) * WORLD.half],
      }),
    );
  }

  private keep<T extends Object3D>(object: T): T {
    this.scene.add(object);
    this.objects.push(object);
    return object;
  }
}
