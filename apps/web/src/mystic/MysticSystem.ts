import { sampleHeight, SITES, type OrbitalKind, type Vec3 } from '@cmr/core';
import { type Group, type Object3D, type PerspectiveCamera, type PointLight, type Raycaster, type Scene, Vector3 } from 'three';
import { disposeObject } from '../engine/dispose.ts';
import { nextFrame, type BuildContext } from '../world/context.ts';
import { CrystalField } from './crystals.ts';
import { createBeams, createGate, createMonolithRing, createRuins, type Ruin } from './landmarks.ts';
import { OrbitalCloud } from './orbitalCloud.ts';
import { ShardField } from './shards.ts';
import { Wisp } from './wisp.ts';

export type Pick = { kind: 'shard'; index: number } | { kind: 'crystal'; index: number; point: Vector3 };

export class MysticSystem {
  crystals: CrystalField | null = null;
  shards: ShardField | null = null;
  orbitals: OrbitalCloud[] = [];
  readonly wisp: Wisp;
  gateCenter = new Vector3();
  gateYaw = 0;
  singularityCenter = new Vector3();
  monolithGround = 0;
  private singularity: Group | null = null;
  private ruins: Ruin[] = [];
  private objects: Object3D[] = [];
  private readonly scene: Scene;
  private readonly lights: PointLight[];

  constructor(scene: Scene, siteLights: PointLight[]) {
    this.scene = scene;
    this.lights = siteLights;
    this.wisp = new Wisp(scene);
  }

  get ruinCenters(): Vec3[] {
    return this.ruins.map((r) => r.group.position);
  }

  dispose(): void {
    for (const o of this.objects) disposeObject(this.scene, o);
    this.objects = [];
    this.orbitals = [];
    this.ruins = [];
    this.crystals = null;
    this.shards = null;
    this.singularity = null;
  }

  async build(ctx: BuildContext): Promise<void> {
    this.dispose();
    const { tier, params, hf, rnd } = ctx;

    ctx.progress('Growing the crystal spires');
    this.crystals = new CrystalField(ctx, Math.round(tier.crystals * (0.6 + params.flora * 0.4)));
    this.keep(this.crystals.mesh);
    await nextFrame();
    this.shards = new ShardField(ctx, tier.shards);
    this.keep(this.shards.mesh);
    this.keep(this.shards.lines);

    ctx.progress('Solving wavefunctions');
    const ring = createMonolithRing(ctx);
    this.keep(ring.group);
    this.singularity = ring.singularity;
    this.monolithGround = ring.ground;
    this.singularityCenter = ring.singularity.position.clone();
    const clouds: Array<[OrbitalKind, Vector3, number, number]> = [
      ['3d_z2', this.singularityCenter.clone(), 0.75, tier.orbital],
      ['2p_z', new Vector3(0, sampleHeight(hf, 0, 0) + 16, 0), 1.6, Math.round(tier.orbital * 0.7)],
      ['3d_xz', new Vector3(SITES.lake.x, params.water + 14, SITES.lake.z), 0.9, Math.round(tier.orbital * 0.8)],
    ];
    this.orbitals = clouds.map(([kind, center, scale, count]) => new OrbitalCloud(kind, center, scale, rnd, count));
    for (const o of this.orbitals) this.keep(o.points);
    await nextFrame();

    ctx.progress('Raising the ruins and the gate');
    const ruins = createRuins(ctx);
    this.ruins = ruins.ruins;
    this.keep(ruins.group);
    const gate = createGate(ctx);
    this.gateCenter = gate.center;
    this.gateYaw = gate.yaw;
    this.keep(gate.group);
    this.keep(createBeams(ctx));

    const place = (light: PointLight, x: number, y: number, z: number) => light.position.set(x, y, z);
    place(this.lights[0]!, SITES.monolith.x, ring.ground + 10, SITES.monolith.z);
    place(this.lights[1]!, SITES.gate.x, gate.center.y + 0.5, SITES.gate.z);
    place(this.lights[2]!, SITES.lake.x, params.water + 8, SITES.lake.z);
    this.lights[0]!.intensity = 6;
    this.lights[2]!.intensity = 3.5;
  }

  /** Returns the orbitals that were observed for the first time this frame. */
  update(dt: number, t: number, camera: PerspectiveCamera, viewDirection: Vector3, player: Vector3): OrbitalKind[] {
    this.shards?.update(t);
    if (this.singularity) {
      this.singularity.rotation.y = t * 0.15;
      this.singularity.getObjectByName('disk')!.rotation.z = t * 0.4;
      this.singularity.position.y = this.singularityCenter.y + Math.sin(t * 0.7) * 0.5;
    }
    for (const r of this.ruins) {
      r.group.rotation.y += r.spin * dt;
      r.group.position.y = r.baseY + Math.sin(t * r.bob + r.phase) * 1.2;
    }
    this.lights[1]!.intensity = 5.5 + Math.sin(t * 2.3) * 1.8;
    this.wisp.update(dt, t, player);
    return this.orbitals.filter((o) => o.update(dt, camera, viewDirection)).map((o) => o.kind);
  }

  pick(raycaster: Raycaster): Pick | null {
    const shard = this.shards?.pick(raycaster) ?? null;
    if (shard !== null) return { kind: 'shard', index: shard };
    const crystal = this.crystals?.pick(raycaster);
    return crystal ? { kind: 'crystal', ...crystal } : null;
  }

  private keep(object: Object3D): void {
    this.scene.add(object);
    this.objects.push(object);
  }
}
