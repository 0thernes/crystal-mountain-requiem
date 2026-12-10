import { sampleHeight, SITES, TAU, WORLD, type Random } from '@cmr/core';
import type { BufferGeometry } from 'three';
import {
  CylinderGeometry,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from '../engine/dispose.ts';
import { appendChunk, instanced } from '../engine/shaderPatch.ts';
import common from '../shaders/common.glsl?raw';
import { groundOk, type BuildContext } from '../world/context.ts';
import { shareUniforms } from '../world/uniforms.ts';

export interface Tree {
  geometry: BufferGeometry;
  tips: Vector3[];
}

/** A branching L-system of tapered segments merged into one geometry. */
export function growTree(rnd: Random, depth: number, length: number, radius: number): Tree {
  const segments: Array<{ from: Vector3; dir: Vector3; length: number; r0: number; r1: number }> = [];
  const tips: Vector3[] = [];

  const deflect = (dir: Vector3, azimuth: number, elevation: number): Vector3 => {
    const axis = Math.abs(dir.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    const u = new Vector3().crossVectors(dir, axis).normalize();
    const v = new Vector3().crossVectors(dir, u).normalize();
    const out = dir
      .clone()
      .multiplyScalar(Math.cos(elevation))
      .addScaledVector(u, Math.sin(elevation) * Math.cos(azimuth))
      .addScaledVector(v, Math.sin(elevation) * Math.sin(azimuth));
    out.y += 0.22;
    return out.normalize();
  };

  const branch = (from: Vector3, dir: Vector3, len: number, rad: number, d: number): void => {
    const end = from.clone().addScaledVector(dir, len);
    segments.push({ from, dir, length: len, r0: rad, r1: rad * (d === 0 ? 0.15 : 0.72) });
    if (d === 0) {
      tips.push(end);
      return;
    }
    const children = d >= 3 || rnd() < 0.55 ? 3 : 2;
    for (let i = 0; i < children; i++) {
      const azimuth = i * 2.399963 + rnd() * 0.9 + d * 1.7;
      branch(end, deflect(dir, azimuth, 0.42 + rnd() * 0.42), len * (0.6 + rnd() * 0.14), rad * 0.64, d - 1);
    }
  };

  branch(new Vector3(0, -0.3, 0), new Vector3(0, 1, 0), length, radius, depth);
  const up = new Vector3(0, 1, 0);
  const rotation = new Quaternion();
  const parts = segments.map((s) => {
    const part = new CylinderGeometry(s.r1, s.r0, s.length, 6, 1, true);
    rotation.setFromUnitVectors(up, s.dir);
    part.applyMatrix4(new Matrix4().compose(s.from.clone().addScaledVector(s.dir, s.length / 2), rotation, new Vector3(1, 1, 1)));
    return part;
  });
  const geometry = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return { geometry, tips };
}

let bark: MeshStandardMaterial | null = null;
let bud: MeshStandardMaterial | null = null;

export function barkMaterial(): MeshStandardMaterial {
  if (bark) return bark;
  const material = shared(new MeshStandardMaterial({ color: 0x17112a, roughness: 0.55, metalness: 0.42, envMapIntensity: 0.9 }));
  material.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(shader, 'vertexShader', '#include <common>', 'varying vec3 vWPos;');
    appendChunk(
      shader,
      'vertexShader',
      '#include <begin_vertex>',
      `{ ${instanced('wp', 'vec4(transformed, 1.0)')} vWPos = (modelMatrix * wp).xyz; }`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <common>',
      `varying vec3 vWPos; uniform float uTime; uniform float uVein;\n${common}`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <emissivemap_fragment>',
      `
      {
        float v = fbm3(vWPos*0.9);
        float line = 1.0 - smoothstep(0.0, 0.05, abs(v - 0.5));
        float pulse = 0.5 + 0.5*sin(uTime*0.9 + vWPos.y*0.8 + v*20.0);
        totalEmissiveRadiance += mix(vec3(0.3,0.5,1.0), vec3(0.7,0.4,1.0), fract(v*3.0)) * line * pulse * 0.5 * uVein;
      }`,
    );
  };
  material.customProgramCacheKey = () => 'cmr-bark';
  bark = material;
  return material;
}

/** Glowing crystal buds at branch tips; they brighten as you approach. */
export function budMaterial(): MeshStandardMaterial {
  if (bud) return bud;
  const material = shared(
    new MeshStandardMaterial({
      color: 0x5a7ab8,
      emissive: 0x4a7dff,
      emissiveIntensity: 0.4,
      roughness: 0.18,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
      envMapIntensity: 1.2,
    }),
  );
  material.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(
      shader,
      'vertexShader',
      '#include <common>',
      'attribute float aPhase; varying float vPhase; varying float vNear; uniform vec3 uPlayer;',
    );
    appendChunk(
      shader,
      'vertexShader',
      '#include <begin_vertex>',
      `
      vPhase = aPhase;
      { ${instanced('wp', 'vec4(0.0, 0.0, 0.0, 1.0)')} vNear = smoothstep(22.0, 4.0, distance((modelMatrix*wp).xyz, uPlayer)); }`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <common>',
      'varying float vPhase; varying float vNear; uniform float uTime; uniform float uAurora; uniform float uDay;',
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <emissivemap_fragment>',
      `
      {
        float pulse = 0.45 + 0.55*pow(0.5+0.5*sin(uTime*1.3 + vPhase*6.283), 2.0);
        vec3 tint = mix(vec3(0.35,0.55,1.0), mix(vec3(0.7,0.4,1.0), vec3(1.0,0.8,0.4), step(0.66, fract(vPhase*7.0))), step(0.33, fract(vPhase*7.0)));
        totalEmissiveRadiance = tint * (0.12 + pulse*0.45 + vNear*0.6) * (0.5 + 0.7*(1.0-uDay)) * (0.8 + 0.4*uAurora);
      }`,
    );
  };
  material.customProgramCacheKey = () => 'cmr-bud';
  bud = material;
  return material;
}

export function createForest(ctx: BuildContext, count: number): Group {
  const { rnd } = ctx;
  const variants = [growTree(rnd, 4, 3.6, 0.32), growTree(rnd, 4, 2.9, 0.26), growTree(rnd, 3, 4.4, 0.36)];
  const radii = [0.32, 0.26, 0.36];
  const placements: Array<{ x: number; y: number; z: number; variant: number; yaw: number; scale: number }> = [];

  for (let tries = 0; placements.length < count && tries < count * 20; tries++) {
    let x: number;
    let z: number;
    if (rnd() < 0.55) {
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd()) * SITES.grove.r;
      x = SITES.grove.x + Math.cos(a) * r;
      z = SITES.grove.z + Math.sin(a) * r;
    } else {
      x = (rnd() * 2 - 1) * WORLD.bound;
      z = (rnd() * 2 - 1) * WORLD.bound;
    }
    if (!groundOk(ctx, x, z, { minNormalY: 0.62, maxHeight: ctx.snowLine - 6, minAboveWater: 1.2 })) continue;
    if (placements.some((p) => Math.hypot(p.x - x, p.z - z) < 3.2)) continue;
    placements.push({
      x,
      z,
      y: sampleHeight(ctx.hf, x, z),
      variant: Math.floor(rnd() * 3),
      yaw: rnd() * TAU,
      scale: 0.85 + rnd() * 1.2,
    });
  }

  const group = new Group();
  const budCount = Math.max(
    1,
    placements.reduce((sum, p) => sum + variants[p.variant]!.tips.length, 0),
  );
  const budGeometry = new OctahedronGeometry(0.28, 0);
  const buds = new InstancedMesh(budGeometry, budMaterial(), budCount);
  const phase = new Float32Array(budCount);
  const dummy = new Object3D();
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const euler = new Euler();
  let b = 0;

  variants.forEach((variant, v) => {
    const mine = placements.filter((p) => p.variant === v);
    if (!mine.length) {
      variant.geometry.dispose();
      return;
    }
    const trunks = new InstancedMesh(variant.geometry, barkMaterial(), mine.length);
    mine.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      ctx.colliders.add({ x: p.x, z: p.z, r: radii[v]! * p.scale * 1.3, top: p.y + 9 * p.scale });
      for (const tip of variant.tips) {
        euler.set(rnd() * TAU, rnd() * TAU, rnd() * TAU);
        const s = 0.6 + rnd() * 0.9;
        matrix.compose(tip, rotation.setFromEuler(euler), new Vector3(s * 0.7, s * 1.6, s * 0.7)).premultiply(dummy.matrix);
        buds.setMatrixAt(b, matrix);
        phase[b] = rnd();
        b++;
      }
    });
    trunks.castShadow = trunks.receiveShadow = true;
    group.add(trunks);
  });

  buds.count = b;
  budGeometry.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1));
  buds.frustumCulled = false;
  group.add(buds);
  return group;
}
