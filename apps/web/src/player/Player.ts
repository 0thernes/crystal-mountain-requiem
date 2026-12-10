import { clamp, damp, WORLD, type ColliderGrid } from '@cmr/core';
import { Vector3 } from 'three';

export type MoveMode = 'fly' | 'walk';

/** Continuous controls for one frame, each axis in -1..1. */
export interface MoveInput {
  forward: number;
  strafe: number;
  turn: number;
  pitch: number;
  ascend: number;
  sprint: boolean;
  jump: boolean;
}

export interface Terrain {
  heightAt: (x: number, z: number) => number;
  water: number;
  colliders: ColliderGrid;
}

const EYE = 1.7;
const BODY_RADIUS = 0.45;
const GRAVITY = 20;
const PITCH_LIMIT = 1.35;

export class Player {
  readonly position = new Vector3(0, 30, 120);
  readonly velocity = new Vector3();
  yaw = 0;
  pitch = -0.06;
  /** Mouse-wheel speed multiplier. */
  speed = 1;
  mode: MoveMode = 'fly';
  private onGround = false;

  get horizontalSpeed(): number {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  place(x: number, y: number, z: number, yaw: number, pitch = -0.06): void {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = pitch;
  }

  look(deltaYaw: number, deltaPitch: number): void {
    this.yaw += deltaYaw;
    this.pitch = clamp(this.pitch + deltaPitch, -PITCH_LIMIT, PITCH_LIMIT);
  }

  update(dt: number, input: MoveInput, terrain: Terrain): void {
    this.look(input.turn * 1.6 * dt, input.pitch * 1.1 * dt);
    if (this.mode === 'fly') this.fly(dt, input);
    else this.walk(dt, input);

    const p = this.position;
    p.addScaledVector(this.velocity, dt);
    const resolved = terrain.colliders.resolve(p.x, p.z, p.y - 1.2, BODY_RADIUS);
    if (resolved.hit) {
      p.x = resolved.x;
      p.z = resolved.z;
    }
    p.x = clamp(p.x, -WORLD.bound, WORLD.bound);
    p.z = clamp(p.z, -WORLD.bound, WORLD.bound);
    this.settle(terrain);
  }

  private fly(dt: number, input: MoveInput): void {
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw);
    const forward = new Vector3(-sin * Math.cos(this.pitch), Math.sin(this.pitch) * 0.75, -cos * Math.cos(this.pitch));
    const right = new Vector3(cos, 0, -sin);
    // In flight Shift means "descend", so speed is set by the wheel rather than a sprint key.
    const accel = 26 * this.speed;
    const wish = forward.multiplyScalar(input.forward).addScaledVector(right, input.strafe);
    wish.y += input.ascend * 0.8;
    this.velocity.addScaledVector(wish, accel * dt).multiplyScalar(Math.pow(0.08, dt));
  }

  private walk(dt: number, input: MoveInput): void {
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw);
    const pace = (input.sprint ? 10.5 : 4.5) * this.speed;
    let wx = -sin * input.forward + cos * input.strafe;
    let wz = -cos * input.forward - sin * input.strafe;
    const length = Math.hypot(wx, wz);
    if (length > 1) {
      wx /= length;
      wz /= length;
    }
    this.velocity.x = damp(this.velocity.x, wx * pace, 0.0004, dt);
    this.velocity.z = damp(this.velocity.z, wz * pace, 0.0004, dt);
    if (input.jump && this.onGround) {
      this.velocity.y = 7.5;
      this.onGround = false;
    }
    this.velocity.y -= GRAVITY * dt;
  }

  /** Keeps the eye above ground and water, and below the ceiling. */
  private settle(terrain: Terrain): void {
    const p = this.position;
    const ground = terrain.heightAt(p.x, p.z) + EYE;
    // Walking over water, you wade and float at the surface instead of sinking.
    const floor = Math.max(ground, terrain.water + (this.mode === 'walk' ? 0.35 : 0.9));
    this.onGround = false;
    if (p.y <= floor + 0.02) {
      p.y = floor;
      if (this.velocity.y < 0) this.velocity.y = this.mode === 'walk' ? 0 : this.velocity.y * -0.2;
      this.onGround = true;
    } else if (this.mode === 'walk' && this.velocity.y <= 0 && p.y - floor < 0.6) {
      // Stick to gentle downhill slopes instead of hopping.
      p.y = floor;
      this.velocity.y = 0;
      this.onGround = true;
    }
    if (p.y > WORLD.ceiling) {
      p.y = WORLD.ceiling;
      this.velocity.y = Math.min(0, this.velocity.y);
    }
  }
}
