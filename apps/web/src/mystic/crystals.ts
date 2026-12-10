import { sampleHeight, sampleNormal, SITES, TAU, WORLD } from '@cmr/core';
import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshPhysicalMaterial,
  Object3D,
  type Raycaster,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from '../engine/dispose.ts';
import { appendChunk, instanced } from '../engine/shaderPatch.ts';
import common from '../shaders/common.glsl?raw';
import type { BuildContext } from '../world/context.ts';
import { shareUniforms } from '../world/uniforms.ts';

function spireGeometry() {
  const body = new CylinderGeometry(0.22, 0.62, 2.6, 6, 1, false).translate(0, 1.3, 0);
  const tip = new ConeGeometry(0.22, 0.9, 6, 1, false).translate(0, 3.05, 0);
  const root = new CylinderGeometry(0.62, 0.35, 0.6, 6, 1, false).translate(0, -0.3, 0);
  const merged = mergeGeometries([body, tip, root], false);
  body.dispose();
  tip.dispose();
  root.dispose();
  return merged;
}

let material: MeshPhysicalMaterial | null = null;

/** Iridescent spires. Some flicker between two places until observed: looked at, or approached. */
function crystalMaterial(): MeshPhysicalMaterial {
  if (material) return material;
  const mat = shared(
    new MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.86,
      iridescence: 0.55,
      iridescenceIOR: 1.55,
      clearcoat: 0.85,
      clearcoatRoughness: 0.15,
      envMapIntensity: 1.4,
    }),
  );
  mat.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(
      shader,
      'vertexShader',
      '#include <common>',
      'attribute vec4 aSeed; varying vec4 vSeed; varying vec3 vWPos; varying float vNear; uniform float uTime; uniform vec3 uPlayer; uniform vec3 uCamPos; uniform vec3 uCamDir;',
    );
    appendChunk(
      shader,
      'vertexShader',
      '#include <begin_vertex>',
      `
      vSeed = aSeed;
      {
        ${instanced('c', 'vec4(0.0, 0.0, 0.0, 1.0)')}
        vec3 cw = (modelMatrix * c).xyz;
        float dist = distance(cw, uPlayer);
        vNear = smoothstep(30.0, 6.0, dist);
        if (aSeed.z > 0.5) {
          float gaze = smoothstep(0.95, 0.99, dot(normalize(cw - uCamPos), uCamDir)) * smoothstep(70.0, 40.0, dist);
          float collapse = max(smoothstep(18.0, 8.0, dist), gaze);
          float f = step(0.5, fract(uTime*(5.0 + aSeed.w*6.0) + aSeed.x));
          transformed.x += (f*2.0-1.0) * 0.55 * (1.0 - collapse) * (0.6 + aSeed.y);
          transformed.z += (f*2.0-1.0) * 0.35 * (1.0 - collapse);
        }
      }`,
    );
    appendChunk(
      shader,
      'vertexShader',
      '#include <project_vertex>',
      `{ ${instanced('wp', 'vec4(transformed, 1.0)')} vWPos = (modelMatrix * wp).xyz; }`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <common>',
      `varying vec4 vSeed; varying vec3 vWPos; varying float vNear; uniform float uTime; uniform float uDay; uniform float uVein; uniform float uAurora; uniform vec4 uPing;\n${common}`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <emissivemap_fragment>',
      `
      {
        float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
        float incl = fbm3(vWPos*1.6 + vSeed.x*10.0);
        float lines = 1.0 - smoothstep(0.0, 0.06, abs(incl - 0.5));
        float pulse = 0.5 + 0.5*sin(uTime*(0.5 + vSeed.y*0.8) + vSeed.x*6.283);
        vec3 tint = mix(vec3(0.30,0.60,1.0), vec3(0.70,0.40,1.0), vSeed.y);
        tint = mix(tint, vec3(1.0,0.82,0.45), step(0.82, vSeed.x));
        tint = mix(tint, vec3(0.80,0.86,0.95), step(0.93, vSeed.x));
        float age = uTime - uPing.w;
        float pd = distance(vWPos, uPing.xyz);
        float ping = ((1.0 - smoothstep(0.0, 3.0, abs(pd - age*16.0))) * exp(-age*0.9) * 2.0 + smoothstep(6.0, 0.0, pd) * exp(-age*1.5) * 3.0) * step(0.0, age);
        float glow = (0.05 + 0.2*pulse) * uVein + lines*0.45*pulse + fres*0.3 + vNear*0.45 + ping;
        totalEmissiveRadiance += tint * glow * (0.45 + 0.75*(1.0-uDay)) * (0.85 + 0.3*uAurora);
      }`,
    );
  };
  mat.customProgramCacheKey = () => 'cmr-crystal';
  material = mat;
  return mat;
}

export interface Crystal {
  /** Resonant point, partway up the spire. */
  center: Vector3;
  size: number;
}

export class CrystalField {
  readonly mesh: InstancedMesh;
  readonly crystals: Crystal[] = [];

  constructor(ctx: BuildContext, count: number) {
    const { rnd, hf, params } = ctx;
    const geometry = spireGeometry();
    this.mesh = new InstancedMesh(geometry, crystalMaterial(), count);
    const seed = new Float32Array(count * 4);
    const color = new Color();
    const dummy = new Object3D();
    const placed: Array<[number, number]> = [];

    for (let tries = 0; this.crystals.length < count && tries < count * 30; tries++) {
      const mode = rnd();
      let x: number;
      let z: number;
      if (mode < 0.45) {
        const a = rnd() * TAU,
          r = 18 + rnd() ** 0.7 * 90;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
      } else if (mode < 0.65) {
        const a = rnd() * TAU,
          r = rnd() * SITES.monolith.r * 2.2 + SITES.monolith.r;
        x = SITES.monolith.x + Math.cos(a) * r;
        z = SITES.monolith.z + Math.sin(a) * r;
      } else {
        x = (rnd() * 2 - 1) * WORLD.bound;
        z = (rnd() * 2 - 1) * WORLD.bound;
      }
      if (Math.abs(x) > WORLD.bound || Math.abs(z) > WORLD.bound) continue;
      const y = sampleHeight(hf, x, z);
      if (y < params.water - 2 || sampleNormal(hf, x, z).y < 0.45) continue;
      if (Math.hypot(x - SITES.monolith.x, z - SITES.monolith.z) < SITES.monolith.r + 1) continue;
      if (Math.hypot(x - SITES.gate.x, z - SITES.gate.z) < SITES.gate.r + 3) continue;
      if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 2.2)) continue;

      const s = 0.5 + rnd() ** 1.8 * 3.6;
      const width = s * (0.7 + rnd() * 0.6);
      const height = s * (0.9 + rnd() * 1.1);
      const depth = s * (0.7 + rnd() * 0.6);
      dummy.position.set(x, y - 0.4, z);
      dummy.rotation.set((rnd() - 0.5) * 0.6, rnd() * TAU, (rnd() - 0.5) * 0.6);
      dummy.scale.set(width, height, depth);
      dummy.updateMatrix();
      const i = this.crystals.length;
      this.mesh.setMatrixAt(i, dummy.matrix);
      const hue = rnd();
      seed.set([hue, rnd(), rnd() < 0.22 ? 1 : 0, rnd()], i * 4);
      color.setHex(hue > 0.93 ? 0xdfe6f2 : hue > 0.82 ? 0xf1cf7f : rnd() < 0.5 ? 0x6fa8ff : 0xb07cff);
      this.mesh.setColorAt(i, color);
      placed.push([x, z]);
      this.crystals.push({ center: new Vector3(x, y + s * 1.5, z), size: s });
      ctx.colliders.add({ x, z, r: Math.max(width, depth) * 0.45, top: y + height * 3.1 });
    }
    this.mesh.count = this.crystals.length;
    geometry.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** The crystal under the ray, if any. */
  pick(raycaster: Raycaster): { index: number; point: Vector3 } | null {
    const hit = raycaster.intersectObject(this.mesh, false)[0];
    return hit?.instanceId === undefined ? null : { index: hit.instanceId, point: hit.point };
  }

  /** Nearest crystal whose resonance radius contains `p`, or -1. */
  touching(p: Vector3): number {
    let best = -1;
    let bestDistance = Infinity;
    this.crystals.forEach((c, i) => {
      const d = c.center.distanceTo(p);
      if (d < 4.5 + c.size * 1.2 && d < bestDistance) {
        best = i;
        bestDistance = d;
      }
    });
    return best;
  }
}
