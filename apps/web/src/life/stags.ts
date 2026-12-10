import { clamp, lerp, sampleHeight, sampleNormal, TAU, WORLD, wrapAngle, type Random } from '@cmr/core';
import {
  AdditiveBlending,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import { shared } from '../engine/dispose.ts';
import { glowTexture } from '../engine/textures.ts';
import { groundOk, type BuildContext } from '../world/context.ts';
import { barkMaterial, budMaterial, growTree } from './trees.ts';

let hide: MeshStandardMaterial | null = null;
let aura: SpriteMaterial | null = null;

const hideMaterial = () =>
  (hide ??= shared(
    new MeshStandardMaterial({
      color: 0x2a2848,
      roughness: 0.5,
      metalness: 0.45,
      emissive: 0x1a2466,
      emissiveIntensity: 0.35,
      envMapIntensity: 1.1,
    }),
  ));
const auraMaterial = () =>
  (aura ??= shared(
    new SpriteMaterial({
      map: glowTexture(),
      color: 0x6688ff,
      transparent: true,
      opacity: 0.35,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  ));

interface Leg {
  hip: Group;
  knee: Group;
  offset: number;
}

function buildBody(rnd: Random) {
  const root = new Group();
  const mat = hideMaterial();
  const body = new Mesh(new CapsuleGeometry(0.42, 1.5, 4, 10), mat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 1.55;
  body.castShadow = true;
  const neck = new Group();
  neck.position.set(0, 1.75, 0.95);
  const throat = new Mesh(new CylinderGeometry(0.14, 0.22, 1, 8), mat);
  throat.position.set(0, 0.42, 0.18);
  throat.rotation.x = -0.45;
  throat.castShadow = true;
  const head = new Mesh(new CapsuleGeometry(0.16, 0.45, 3, 8), mat);
  head.position.set(0, 0.86, 0.55);
  head.rotation.x = Math.PI / 2 - 0.35;
  neck.add(throat, head);

  const antler = growTree(rnd, 2, 0.55, 0.05);
  const dummy = new Object3D();
  for (const side of [-1, 1]) {
    const branch = new Mesh(antler.geometry, barkMaterial());
    branch.position.set(side * 0.12, 0.98, 0.42);
    branch.rotation.set(-0.5, 0, side * 0.55);
    branch.scale.setScalar(0.9);
    const crystals = new OctahedronGeometry(0.28, 0);
    const buds = new InstancedMesh(crystals, budMaterial(), antler.tips.length);
    const phase = new Float32Array(antler.tips.length);
    antler.tips.forEach((tip, i) => {
      dummy.position.copy(tip);
      dummy.rotation.set(rnd() * 3, rnd() * 3, 0);
      dummy.scale.set(0.35, 0.7, 0.35);
      dummy.updateMatrix();
      buds.setMatrixAt(i, dummy.matrix);
      phase[i] = rnd();
    });
    crystals.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1));
    buds.frustumCulled = false;
    branch.add(buds);
    neck.add(branch);
  }

  const legs: Leg[] = [];
  for (const [x, z] of [
    [-0.3, 0.6],
    [0.3, 0.6],
    [-0.3, -0.6],
    [0.3, -0.6],
  ] as const) {
    const hip = new Group();
    hip.position.set(x, 1.35, z);
    const upper = new Mesh(new CylinderGeometry(0.08, 0.07, 0.7, 7), mat);
    upper.position.y = -0.35;
    upper.castShadow = true;
    const knee = new Group();
    knee.position.y = -0.7;
    const lower = new Mesh(new CylinderGeometry(0.06, 0.045, 0.68, 7), mat);
    lower.position.y = -0.34;
    knee.add(lower);
    hip.add(upper, knee);
    root.add(hip);
    legs.push({ hip, knee, offset: x < 0 === z > 0 ? 0 : Math.PI });
  }

  // A glow sprite rather than a point light: adding lights would force shader recompiles.
  const glow = new Sprite(auraMaterial());
  glow.position.set(0, 2.5, 0.9);
  glow.scale.setScalar(3.5);
  root.add(body, neck, glow);
  return { root, neck, legs, body };
}

export type StagState = 'graze' | 'walk' | 'flee';

export class Stag {
  readonly object: Group;
  readonly position: Vector3;
  state: StagState = 'graze';
  private readonly neck: Group;
  private readonly legs: Leg[];
  private readonly body: Mesh;
  private readonly ctx: BuildContext;
  private readonly target = new Vector3();
  private yaw: number;
  private timer: number;
  private speed = 0;
  private gait = 0;
  private headUp = 0;

  constructor(ctx: BuildContext, x: number, z: number) {
    this.ctx = ctx;
    const parts = buildBody(ctx.rnd);
    this.object = parts.root;
    this.neck = parts.neck;
    this.legs = parts.legs;
    this.body = parts.body;
    this.position = new Vector3(x, sampleHeight(ctx.hf, x, z), z);
    this.object.position.copy(this.position);
    this.object.scale.setScalar(0.85 + ctx.rnd() * 0.35);
    this.yaw = ctx.rnd() * TAU;
    this.timer = 2 + ctx.rnd() * 5;
  }

  /**
   * Stags are startled by fast movement nearby, but let a gentle visitor come close
   * and watch them. `playerSpeed` is in metres per second.
   */
  update(dt: number, t: number, player: Vector3, playerSpeed: number): void {
    const distance = Math.hypot(this.position.x - player.x, this.position.z - player.z);
    const level = Math.abs(player.y - this.position.y) < 12;
    const startled = level && ((distance < 16 && playerSpeed > 5.5) || distance < 3.5);
    if (startled && this.state !== 'flee' && this.chooseTarget(player)) {
      this.state = 'flee';
      this.timer = 5;
    }
    this.timer -= dt;
    if (this.state === 'graze') this.graze(dt, player, distance);
    else this.travel(dt);
    this.animate(dt, t);
  }

  private graze(dt: number, player: Vector3, distance: number): void {
    this.speed = lerp(this.speed, 0, dt * 3);
    const curious = distance < 18;
    this.headUp = lerp(this.headUp, curious ? 1 : -0.4, dt * 2);
    if (curious) {
      const face = Math.atan2(player.x - this.position.x, player.z - this.position.z);
      this.yaw += clamp(wrapAngle(face - this.yaw), -0.8 * dt, 0.8 * dt);
    }
    if (this.timer < 0 && !curious) {
      if (this.chooseTarget()) this.state = 'walk';
      this.timer = 6 + this.ctx.rnd() * 10;
    }
  }

  private travel(dt: number): void {
    const want = this.state === 'flee' ? 5.5 : 1.6;
    const dx = this.target.x - this.position.x;
    const dz = this.target.z - this.position.z;
    this.yaw += clamp(wrapAngle(Math.atan2(dx, dz) - this.yaw), -2.2 * dt, 2.2 * dt);
    this.speed = lerp(this.speed, want, dt * 2.5);
    this.position.x = clamp(this.position.x + Math.sin(this.yaw) * this.speed * dt, -WORLD.bound + 5, WORLD.bound - 5);
    this.position.z = clamp(this.position.z + Math.cos(this.yaw) * this.speed * dt, -WORLD.bound + 5, WORLD.bound - 5);
    this.headUp = lerp(this.headUp, this.state === 'flee' ? 1.2 : 0.6, dt * 2);
    if (Math.hypot(dx, dz) < 1.5 || this.timer < 0) {
      this.state = 'graze';
      this.timer = 3 + this.ctx.rnd() * 6;
    }
  }

  private chooseTarget(fleeFrom?: Vector3): boolean {
    const { rnd } = this.ctx;
    for (let i = 0; i < 12; i++) {
      const a = fleeFrom
        ? Math.atan2(this.position.z - fleeFrom.z, this.position.x - fleeFrom.x) + (rnd() - 0.5) * 1.2
        : rnd() * TAU;
      const r = fleeFrom ? 20 + rnd() * 15 : 8 + rnd() * 22;
      const x = this.position.x + Math.cos(a) * r;
      const z = this.position.z + Math.sin(a) * r;
      if (groundOk(this.ctx, x, z, { minNormalY: 0.7, maxHeight: this.ctx.snowLine + 4, minAboveWater: 0.6 })) {
        this.target.set(x, 0, z);
        return true;
      }
    }
    return false;
  }

  private animate(dt: number, t: number): void {
    const ground = sampleHeight(this.ctx.hf, this.position.x, this.position.z);
    this.position.y = lerp(this.position.y, Math.max(ground, this.ctx.params.water + 0.2), Math.min(1, dt * 6));
    this.gait += this.speed * dt * 2.4;
    const moving = clamp(this.speed / 1.5, 0, 1);
    for (const leg of this.legs) {
      leg.hip.rotation.x = Math.sin(this.gait + leg.offset) * 0.55 * moving;
      leg.knee.rotation.x = Math.max(0, -Math.sin(this.gait + leg.offset + 0.6)) * 0.9 * moving;
    }
    this.body.position.y = 1.55 + Math.abs(Math.sin(this.gait)) * 0.05 * moving;
    this.neck.rotation.x = lerp(0.45, -0.25, clamp(this.headUp, 0, 1.2)) + Math.sin(t * 1.7) * 0.03;
    this.object.position.copy(this.position);
    this.object.rotation.set(0, this.yaw, 0);
    const n = sampleNormal(this.ctx.hf, this.position.x, this.position.z);
    this.object.rotateX(Math.atan2(-(n.x * Math.sin(this.yaw) + n.z * Math.cos(this.yaw)), n.y) * 0.8);
  }
}
