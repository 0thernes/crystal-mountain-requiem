import { sampleHeight, TAU, WORLD } from '@cmr/core';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  MeshPhysicalMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
} from 'three';
import { shared } from '../engine/dispose.ts';
import { appendChunk } from '../engine/shaderPatch.ts';
import type { BuildContext } from '../world/context.ts';
import { shareUniforms } from '../world/uniforms.ts';

let material: MeshPhysicalMaterial | null = null;

function jellyMaterial(): MeshPhysicalMaterial {
  if (material) return material;
  const mat = shared(
    new MeshPhysicalMaterial({
      color: 0x9db4ff,
      transparent: true,
      opacity: 0.5,
      roughness: 0.12,
      metalness: 0,
      emissive: 0x3355ff,
      emissiveIntensity: 0.9,
      side: DoubleSide,
      depthWrite: false,
      clearcoat: 0.6,
    }),
  );
  mat.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(
      shader,
      'vertexShader',
      '#include <common>',
      'attribute float aPhase; varying float vPhase; uniform float uTime;',
    );
    appendChunk(
      shader,
      'vertexShader',
      '#include <begin_vertex>',
      `
      vPhase = aPhase;
      {
        float ph = uTime*1.3 + aPhase*6.283;
        float pulse = 0.86 + 0.14*sin(ph);
        transformed.xz *= pulse;
        transformed.y *= 1.0 + (1.0-pulse)*1.6 + 0.08*sin(ph*2.0 + position.x*3.0);
      }`,
    );
    appendChunk(shader, 'fragmentShader', '#include <common>', 'varying float vPhase; uniform float uTime; uniform float uDay;');
    appendChunk(
      shader,
      'fragmentShader',
      '#include <emissivemap_fragment>',
      `
      {
        float pulse = pow(max(sin(uTime*1.3 + vPhase*6.283), 0.0), 2.0);
        vec3 tint = mix(vec3(0.3,0.45,1.0), vec3(0.75,0.45,1.0), fract(vPhase*3.0));
        float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.5);
        totalEmissiveRadiance = tint * (0.3 + 0.9*pulse) * (0.5 + rim*1.2) * (0.45 + 0.65*(1.0-uDay));
      }`,
    );
  };
  mat.customProgramCacheKey = () => 'cmr-jelly';
  material = mat;
  return mat;
}

const TENTACLES = 6;
const SEGMENTS = 7;

interface Drift {
  x: number;
  z: number;
  radius: number;
  speed: number;
  phase: number;
  base: number;
  scale: number;
  pulsePhase: number;
}

/** Slow-orbiting lantern jellyfish with line tentacles. */
export class Jellies {
  readonly mesh: InstancedMesh;
  readonly lines: LineSegments;
  readonly positions: Vector3[];
  private readonly drift: Drift[] = [];
  private readonly lastPulse: number[];
  private readonly dummy = new Object3D();

  constructor(ctx: BuildContext, count: number) {
    const { rnd, hf } = ctx;
    const geometry = new SphereGeometry(1, 22, 12, 0, TAU, 0, Math.PI * 0.56);
    this.mesh = new InstancedMesh(geometry, jellyMaterial(), count);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      let x = 0;
      let z = 0;
      for (let tries = 0; tries < 20; tries++) {
        x = (rnd() * 2 - 1) * (WORLD.bound - 20);
        z = (rnd() * 2 - 1) * (WORLD.bound - 20);
        if (sampleHeight(hf, x, z) <= ctx.snowLine) break;
      }
      phase[i] = rnd();
      const radius = 6 + rnd() * 18;
      const speed = 0.03 + rnd() * 0.05;
      const start = rnd() * TAU;
      const cruise = Math.max(sampleHeight(hf, x, z), ctx.params.water) + 9 + rnd() * 22;
      const scale = 0.7 + rnd() * 1.4;
      // Lift any whose circle would cross higher ground: room for the bob and the trailing tentacles.
      let crest = 0;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TAU;
        crest = Math.max(crest, sampleHeight(hf, x + Math.cos(a) * radius, z + Math.sin(a) * radius));
      }
      const base = Math.max(cruise, crest + 3.7 + 3.5 * scale);
      this.drift.push({ x, z, radius, speed, phase: start, base, scale, pulsePhase: phase[i]! });
    }
    geometry.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    const lineGeometry = new BufferGeometry();
    lineGeometry.setAttribute('position', new BufferAttribute(new Float32Array(count * TENTACLES * SEGMENTS * 6), 3));
    this.lines = new LineSegments(
      lineGeometry,
      new LineBasicMaterial({ color: 0x93a9ff, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.lines.frustumCulled = false;
    this.positions = Array.from({ length: count }, () => new Vector3());
    this.lastPulse = new Array<number>(count).fill(0);
  }

  update(t: number): void {
    const attribute = this.lines.geometry.attributes.position as BufferAttribute;
    const line = attribute.array as Float32Array;
    let k = 0;
    this.drift.forEach((d, i) => {
      const a = t * d.speed + d.phase;
      const x = d.x + Math.cos(a) * d.radius;
      const z = d.z + Math.sin(a) * d.radius;
      const y = d.base + Math.sin(t * 0.35 + d.phase) * 3 + Math.sin(t * 1.3 + d.pulsePhase * TAU) * 0.6;
      this.positions[i]!.set(x, y, z);
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(Math.sin(t * 0.5 + d.phase) * 0.15, a, Math.cos(t * 0.45 + d.phase) * 0.15);
      this.dummy.scale.setScalar(d.scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      for (let j = 0; j < TENTACLES; j++) {
        const ta = (j / TENTACLES) * TAU;
        const ox = Math.cos(ta) * 0.6 * d.scale;
        const oz = Math.sin(ta) * 0.6 * d.scale;
        let px = x + ox,
          py = y - 0.1,
          pz = z + oz;
        for (let s = 0; s < SEGMENTS; s++) {
          const nx = x + ox + Math.sin(t * 1.6 + s * 0.7 + j + d.phase) * 0.09 * s * d.scale;
          const ny = y - 0.1 - (s + 1) * 0.5 * d.scale;
          const nz = z + oz + Math.cos(t * 1.3 + s * 0.6 + j) * 0.09 * s * d.scale;
          line.set([px, py, pz, nx, ny, nz], k);
          k += 6;
          px = nx;
          py = ny;
          pz = nz;
        }
      }
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    attribute.needsUpdate = true;
  }

  /** Jellies that just peaked in their pulse near `listener` (used for sound). */
  pulsesNear(t: number, listener: Vector3, range: number): Vector3[] {
    const out: Vector3[] = [];
    this.drift.forEach((d, i) => {
      if (Math.sin(t * 1.3 + d.pulsePhase * TAU) <= 0.98 || t - this.lastPulse[i]! <= 3) return;
      this.lastPulse[i] = t;
      if (this.positions[i]!.distanceTo(listener) < range) out.push(this.positions[i]!);
    });
    return out;
  }
}
