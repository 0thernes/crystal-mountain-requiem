import { clamp, sampleHeight, TAU, WORLD, type Heightfield, type Random } from '@cmr/core';
import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from 'three';
import { shared } from '../engine/dispose.ts';
import { appendChunk, instanced } from '../engine/shaderPatch.ts';
import { shareUniforms } from '../world/uniforms.ts';

function birdGeometry(): BufferGeometry {
  const p: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => p.push(...a, ...b, ...c);
  const nose = [0, 0, 0.42],
    tail = [0, 0.02, -0.22],
    left = [-0.06, 0, -0.1],
    right = [0.06, 0, -0.1];
  const top = [0, 0.07, -0.05],
    bottom = [0, -0.05, -0.05];
  tri(nose, right, top);
  tri(nose, top, left);
  tri(nose, left, bottom);
  tri(nose, bottom, right);
  tri(tail, top, right);
  tri(tail, left, top);
  tri(tail, bottom, left);
  tri(tail, right, bottom);
  const wingFront = [0, 0.01, 0.12],
    wingBack = [0, 0.01, -0.14];
  for (const tip of [
    [-0.62, 0.02, -0.02],
    [0.62, 0.02, -0.02],
  ]) {
    tri(wingFront, tip, wingBack);
    tri(wingFront, wingBack, tip);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

let material: MeshStandardMaterial | null = null;

/** Birds flap on the GPU and shimmer between positions while nobody looks at them. */
function birdMaterial(): MeshStandardMaterial {
  if (material) return material;
  const mat = shared(
    new MeshStandardMaterial({ color: 0xc8d4ea, roughness: 0.5, metalness: 0.4, emissive: 0x2244aa, emissiveIntensity: 0.3 }),
  );
  mat.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(
      shader,
      'vertexShader',
      '#include <common>',
      'attribute float aPhase; uniform float uTime; uniform vec3 uCamPos; uniform vec3 uCamDir;',
    );
    appendChunk(
      shader,
      'vertexShader',
      '#include <begin_vertex>',
      `
      {
        float wing = smoothstep(0.08, 0.3, abs(position.x));
        transformed.y += sin(uTime*9.0 + aPhase*6.283) * wing * abs(position.x) * 0.7;
        ${instanced('wp', 'vec4(0.0, 0.0, 0.0, 1.0)')}
        float observed = smoothstep(0.86, 0.985, dot(normalize((modelMatrix*wp).xyz - uCamPos), uCamDir));
        transformed += vec3(sin(uTime*23.0 + aPhase*40.0), sin(uTime*19.0 + aPhase*31.0), sin(uTime*29.0 + aPhase*17.0)) * (1.0 - observed) * 0.35;
      }`,
    );
  };
  mat.customProgramCacheKey = () => 'cmr-bird';
  material = mat;
  return mat;
}

/** Boids: separation, alignment, cohesion, a wandering target, terrain avoidance and fear of the player. */
export class Flock {
  readonly mesh: InstancedMesh;
  private readonly pos: Vector3[] = [];
  private readonly vel: Vector3[] = [];
  private readonly target = new Vector3();
  private nextTargetAt = 0;
  private readonly home: Vector3;
  private readonly rnd: Random;
  private readonly hf: Heightfield;
  private readonly water: number;
  private readonly dummy = new Object3D();
  private readonly alignment = new Vector3();
  private readonly cohesion = new Vector3();
  private readonly separation = new Vector3();
  private readonly ahead = new Vector3();

  constructor(count: number, home: Vector3, rnd: Random, hf: Heightfield, water: number) {
    this.home = home;
    this.rnd = rnd;
    this.hf = hf;
    this.water = water;
    const geometry = birdGeometry();
    this.mesh = new InstancedMesh(geometry, birdMaterial(), count);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.pos.push(new Vector3((rnd() - 0.5) * 20, (rnd() - 0.5) * 8, (rnd() - 0.5) * 20).add(home));
      this.vel.push(new Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.2, rnd() - 0.5).normalize().multiplyScalar(8));
      phase[i] = rnd();
    }
    geometry.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1));
    this.mesh.frustumCulled = false;
  }

  update(dt: number, t: number, player: Vector3): void {
    if (t > this.nextTargetAt) this.pickTarget(t);
    const { pos, vel } = this;
    for (let i = 0; i < pos.length; i++) {
      const p = pos[i]!;
      const v = vel[i]!;
      this.flock(i, p, v, dt);
      const toTarget = this.ahead.copy(this.target).sub(p);
      v.addScaledVector(toTarget, (4 * dt) / (toTarget.length() + 0.01));
      const ground = sampleHeight(this.hf, p.x, p.z) + 6;
      if (p.y < ground) v.y += (ground - p.y) * 3 * dt;
      if (p.y > 95) v.y -= (p.y - 95) * dt;
      const away = this.ahead.copy(p).sub(player);
      const d2 = away.lengthSq();
      if (d2 < 100) v.addScaledVector(away, (((100 - d2) / 100) * 22 * dt) / Math.sqrt(d2 + 0.01));
      if (Math.abs(p.x) > WORLD.bound - 10) v.x -= Math.sign(p.x) * 6 * dt;
      if (Math.abs(p.z) > WORLD.bound - 10) v.z -= Math.sign(p.z) * 6 * dt;
      const speed = v.length();
      v.multiplyScalar(clamp(speed, 6, 13) / (speed + 1e-6));
      p.addScaledVector(v, dt);
      this.dummy.position.copy(p);
      this.dummy.lookAt(this.ahead.copy(p).add(v));
      this.dummy.rotateZ(clamp(-v.x * 0.02, -0.5, 0.5));
      this.dummy.scale.setScalar(1.15);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private pickTarget(t: number): void {
    this.nextTargetAt = t + 8 + this.rnd() * 10;
    const a = this.rnd() * TAU;
    const r = 25 + this.rnd() * 60;
    this.target.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
    this.target.y = Math.max(sampleHeight(this.hf, this.target.x, this.target.z) + 12 + this.rnd() * 20, this.water + 10);
  }

  private flock(i: number, p: Vector3, v: Vector3, dt: number): void {
    const { pos, vel, alignment, cohesion, separation } = this;
    alignment.set(0, 0, 0);
    cohesion.set(0, 0, 0);
    separation.set(0, 0, 0);
    let neighbours = 0;
    for (let j = 0; j < pos.length; j++) {
      if (i === j) continue;
      const q = pos[j]!;
      const dx = p.x - q.x,
        dy = p.y - q.y,
        dz = p.z - q.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 64) continue;
      neighbours++;
      alignment.add(vel[j]!);
      cohesion.add(q);
      if (d2 < 5.5) {
        const inv = 1 / (d2 + 0.01);
        separation.x += dx * inv;
        separation.y += dy * inv;
        separation.z += dz * inv;
      }
    }
    if (!neighbours) return;
    alignment.divideScalar(neighbours).sub(v).multiplyScalar(0.9);
    cohesion.divideScalar(neighbours).sub(p).multiplyScalar(0.6);
    v.addScaledVector(alignment, dt)
      .addScaledVector(cohesion, dt)
      .addScaledVector(separation, dt * 9);
  }
}
