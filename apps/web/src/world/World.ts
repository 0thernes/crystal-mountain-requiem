import { ColliderGrid, LEY_LINES, sampleHeight, SITES, type Heightfield, type Vec3, type WorldParams } from '@cmr/core';
import { type Mesh, type Scene, type WebGLRenderer } from 'three';
import { disposeObject } from '../engine/dispose.ts';
import type { Tier } from '../engine/quality.ts';
import { generateHeightfield } from './generate.ts';
import { Lighting } from './lighting.ts';
import { Sky } from './sky.ts';
import { createFarRing, createTerrainMesh } from './terrainMesh.ts';
import { U } from './uniforms.ts';
import { createWater } from './water.ts';

/** Terrain, water, sky and light for the current build, plus the collision grid. */
export class World {
  readonly sky: Sky;
  readonly lighting: Lighting;
  readonly colliders = new ColliderGrid();
  heightfield!: Heightfield;
  summit: Vec3 = { x: 0, y: 0, z: 0 };
  snowLine = 34;
  private meshes: Mesh[] = [];
  private water: Mesh | null = null;
  private readonly scene: Scene;

  constructor(scene: Scene, renderer: WebGLRenderer) {
    this.scene = scene;
    this.sky = new Sky(scene, renderer);
    this.lighting = new Lighting(scene);
  }

  async build(params: WorldParams, tier: Tier, progress: (message: string) => void): Promise<void> {
    const hf = await generateHeightfield({ seed: params.seed, water: params.water, n: tier.terrain }, (v) =>
      progress(`Carving the mountain ${Math.round(v * 100)}%`),
    );
    for (const mesh of this.meshes) disposeObject(this.scene, mesh);
    this.colliders.clear();
    this.heightfield = hf;
    this.summit = findSummit(hf);
    this.snowLine = hf.max * 0.62;
    U.uSnowLine.value = this.snowLine;
    U.uWater.value = params.water;
    LEY_LINES.forEach(([from, to], i) => {
      U.uLeyA.value[i]!.set(SITES[from].x, SITES[from].z);
      U.uLeyB.value[i]!.set(SITES[to].x, SITES[to].z);
    });
    this.water = createWater(hf, tier.water);
    this.water.position.y = params.water;
    this.meshes = [createTerrainMesh(hf), createFarRing(hf, params.seed), this.water];
    this.scene.add(...this.meshes);
    this.lighting.setShadows(tier.shadows, tier.shadowMap);
  }

  setWaterLevel(level: number): void {
    U.uWater.value = level;
    if (this.water) this.water.position.y = level;
  }

  heightAt(x: number, z: number): number {
    return sampleHeight(this.heightfield, x, z);
  }
}

/** The highest sample within 60 m of the centre of the massif. */
function findSummit(hf: Heightfield): Vec3 {
  let best: Vec3 = { x: 0, y: sampleHeight(hf, 0, 0), z: 0 };
  for (let x = -60; x <= 60; x += 2) {
    for (let z = -60; z <= 60; z += 2) {
      if (Math.hypot(x, z) > 60) continue;
      const y = sampleHeight(hf, x, z);
      if (y > best.y) best = { x, y, z };
    }
  }
  return best;
}
