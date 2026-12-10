import { clamp, sampleHeight, TAU } from '@cmr/core';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LineSegments,
  MeshPhysicalMaterial,
  Object3D,
  OctahedronGeometry,
  type Raycaster,
  ShaderMaterial,
} from 'three';
import { shared } from '../engine/dispose.ts';
import { appendChunk } from '../engine/shaderPatch.ts';
import type { BuildContext } from '../world/context.ts';
import { shareUniforms } from '../world/uniforms.ts';

/** How long a measurement stays visible before the pair is prepared again. */
export const MEASUREMENT_SECONDS = 8;

let material: MeshPhysicalMaterial | null = null;

function shardMaterial(): MeshPhysicalMaterial {
  if (material) return material;
  const mat = shared(
    new MeshPhysicalMaterial({
      color: 0xa9c4ff,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.8,
      iridescence: 0.7,
      clearcoat: 1,
      envMapIntensity: 1.5,
    }),
  );
  mat.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(
      shader,
      'vertexShader',
      '#include <common>',
      'attribute vec4 aSeed; attribute vec2 aMeasure; varying vec4 vSeed; varying vec2 vMeasure; uniform float uTime;',
    );
    appendChunk(
      shader,
      'vertexShader',
      '#include <begin_vertex>',
      `
      vSeed = aSeed; vMeasure = aMeasure;
      { float a = uTime*(0.3 + aSeed.y*0.5) + aSeed.x*6.283; float c = cos(a), s = sin(a); transformed.xz = mat2(c,-s,s,c) * transformed.xz; }`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <common>',
      'varying vec4 vSeed; varying vec2 vMeasure; uniform float uTime; uniform float uDay;',
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <emissivemap_fragment>',
      `
      {
        // Unmeasured partners are anti-correlated (aSeed.z = +1 / -1 flips the phase).
        float e = 0.5 + 0.5*sin(uTime*0.9 + vSeed.x*6.283) * vSeed.z;
        float age = uTime - vMeasure.y;
        float flash = 0.0;
        if (vMeasure.x != 0.0 && age < ${MEASUREMENT_SECONDS.toFixed(1)}) {
          e = vMeasure.x > 0.0 ? 0.0 : 1.0;
          flash = 2.5 * exp(-age*2.0) + 0.5;
        }
        vec3 tint = mix(vec3(0.30,0.58,1.0), vec3(1.0,0.78,0.40), e);
        float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0);
        totalEmissiveRadiance += tint * (0.2 + 0.7*e + fres*0.5 + flash) * (0.5 + 0.7*(1.0-uDay));
      }`,
    );
  };
  mat.customProgramCacheKey = () => 'cmr-shard';
  material = mat;
  return mat;
}

interface Shard {
  x: number;
  y: number;
  z: number;
  phase: number;
  scale: number;
  bob: number;
}

export type Outcome = 'up' | 'down';

/** Floating crystal pairs joined by a dashed line; measuring one fixes both. */
export class ShardField {
  readonly mesh: InstancedMesh;
  readonly lines: LineSegments;
  private readonly shards: Shard[] = [];
  private readonly measure: InstancedBufferAttribute;
  private readonly lineMeasure: BufferAttribute;
  private readonly measuredUntil: number[] = [];
  private readonly dummy = new Object3D();

  constructor(ctx: BuildContext, count: number) {
    const { rnd, hf, params } = ctx;
    const geometry = new OctahedronGeometry(1, 0);
    this.mesh = new InstancedMesh(geometry, shardMaterial(), count);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const first = i % 2 === 0;
      let x: number;
      let z: number;
      if (first) {
        x = (rnd() * 2 - 1) * 150;
        z = (rnd() * 2 - 1) * 150;
      } else {
        const partner = this.shards[i - 1]!;
        const a = rnd() * TAU,
          r = 28 + rnd() * 70;
        x = clamp(partner.x + Math.cos(a) * r, -180, 180);
        z = clamp(partner.z + Math.sin(a) * r, -180, 180);
      }
      const y = Math.max(sampleHeight(hf, x, z), params.water) + 8 + rnd() * 34;
      const phase = first ? rnd() : this.shards[i - 1]!.phase;
      this.shards.push({ x, y, z, phase, scale: 0.35 + rnd() * 1.3, bob: 0.3 + rnd() * 0.8 });
      seed.set([phase, rnd(), first ? 1 : -1, rnd()], i * 4);
    }
    geometry.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    this.measure = new InstancedBufferAttribute(new Float32Array(count * 2), 2);
    geometry.setAttribute('aMeasure', this.measure);
    this.mesh.frustumCulled = false;

    const pairs = Math.floor(count / 2);
    const t = new Float32Array(pairs * 2);
    const ph = new Float32Array(pairs * 2);
    for (let p = 0; p < pairs; p++) {
      t.set([0, 1], p * 2);
      ph.set([this.shards[p * 2]!.phase, this.shards[p * 2]!.phase], p * 2);
    }
    const lineGeometry = new BufferGeometry();
    lineGeometry.setAttribute('position', new BufferAttribute(new Float32Array(pairs * 6), 3));
    lineGeometry.setAttribute('aT', new BufferAttribute(t, 1));
    lineGeometry.setAttribute('aPh', new BufferAttribute(ph, 1));
    this.lineMeasure = new BufferAttribute(new Float32Array(pairs * 2).fill(-100), 1);
    lineGeometry.setAttribute('aMeasuredAt', this.lineMeasure);
    const lineMaterial = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader:
        'attribute float aT; attribute float aPh; attribute float aMeasuredAt; varying float vT; varying float vPh; varying float vM; void main(){ vT = aT; vPh = aPh; vM = aMeasuredAt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader:
        'uniform float uTime; varying float vT; varying float vPh; varying float vM; void main(){ float d = fract(vT*18.0 - uTime*1.6 + vPh); float dash = smoothstep(0.0,0.25,d)*smoothstep(0.55,0.3,d); float e = 0.5+0.5*sin(uTime*0.9 + vPh*6.283); vec3 c = mix(vec3(0.3,0.58,1.0), vec3(1.0,0.78,0.4), e); float flash = exp(-max(uTime - vM, 0.0)*1.2); gl_FragColor = vec4(mix(c, vec3(1.0), flash), dash*0.55 + 0.05 + flash*0.8); }',
    });
    shareUniforms(lineMaterial);
    this.lines = new LineSegments(lineGeometry, lineMaterial);
    this.lines.frustumCulled = false;
  }

  update(t: number): void {
    const line = (this.lines.geometry.attributes.position as BufferAttribute).array as Float32Array;
    this.shards.forEach((s, i) => {
      const y = s.y + Math.sin(t * s.bob + s.phase * TAU) * 1.6;
      this.dummy.position.set(s.x, y, s.z);
      this.dummy.rotation.set(t * 0.2 * s.bob, t * 0.3 + s.phase, 0);
      this.dummy.scale.set(s.scale * 0.7, s.scale * 1.5, s.scale * 0.7);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      if (i * 3 < line.length) line.set([s.x, y, s.z], i * 3);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.lines.geometry.attributes.position!.needsUpdate = true;
    this.mesh.boundingSphere = null;
  }

  pick(raycaster: Raycaster): number | null {
    return raycaster.intersectObject(this.mesh, false)[0]?.instanceId ?? null;
  }

  /**
   * Singlet-style measurement: this shard reads up or down at random and its partner instantly
   * reads the opposite. Re-tapping a measured pair returns the same answer.
   */
  measureShard(index: number, t: number): { outcome: Outcome; pair: number; fresh: boolean } {
    const pair = Math.floor(index / 2);
    const first = pair * 2;
    const fresh = (this.measuredUntil[pair] ?? -1) < t;
    if (fresh) {
      const value = Math.random() < 0.5 ? 1 : -1;
      const values = index === first ? [value, -value] : [-value, value];
      this.measure.setXY(first, values[0]!, t);
      this.measure.setXY(first + 1, values[1]!, t);
      this.measure.needsUpdate = true;
      this.lineMeasure.setX(pair * 2, t);
      this.lineMeasure.setX(pair * 2 + 1, t);
      this.lineMeasure.needsUpdate = true;
      this.measuredUntil[pair] = t + MEASUREMENT_SECONDS;
    }
    return { outcome: this.measure.getX(index) > 0 ? 'up' : 'down', pair, fresh };
  }
}
