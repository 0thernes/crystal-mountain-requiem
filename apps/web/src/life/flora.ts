import { sampleHeight, SITES, TAU, WORLD } from '@cmr/core';
import {
  CylinderGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from '../engine/dispose.ts';
import { appendChunk, instanced } from '../engine/shaderPatch.ts';
import { groundOk, type BuildContext } from '../world/context.ts';
import { shareUniforms } from '../world/uniforms.ts';

let mushroom: MeshStandardMaterial | null = null;
let petal: MeshStandardMaterial | null = null;

function mushroomMaterial(): MeshStandardMaterial {
  if (mushroom) return mushroom;
  const material = shared(new MeshStandardMaterial({ color: 0x2a1f3d, roughness: 0.6, metalness: 0.05 }));
  material.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(
      shader,
      'vertexShader',
      '#include <common>',
      'attribute float aPhase; varying float vPhase; varying vec3 vLocal; varying float vNear; uniform vec3 uPlayer; uniform float uTime;',
    );
    appendChunk(
      shader,
      'vertexShader',
      '#include <begin_vertex>',
      `
      vPhase = aPhase; vLocal = position;
      transformed.y *= 1.0 + 0.03*sin(uTime*0.9 + aPhase*6.283);
      { ${instanced('wp', 'vec4(0.0, 0.0, 0.0, 1.0)')} vNear = smoothstep(16.0, 3.0, distance((modelMatrix*wp).xyz, uPlayer)); }`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <common>',
      'varying float vPhase; varying vec3 vLocal; varying float vNear; uniform float uTime; uniform float uDay;',
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <map_fragment>',
      `
      {
        float cap = smoothstep(0.34, 0.42, vLocal.y);
        vec3 capC = mix(vec3(0.22,0.14,0.36), vec3(0.42,0.30,0.62), fract(vPhase*3.0));
        diffuseColor.rgb = mix(vec3(0.55,0.58,0.66), capC, cap);
      }`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <emissivemap_fragment>',
      `
      {
        float under = smoothstep(0.44, 0.30, vLocal.y) * smoothstep(0.05, 0.25, length(vLocal.xz));
        float gills = 0.6 + 0.4*sin(atan(vLocal.z, vLocal.x)*18.0);
        float pulse = 0.55 + 0.45*sin(uTime*1.1 + vPhase*6.283);
        vec3 gc = mix(vec3(0.25,0.6,1.0), vec3(0.85,0.5,1.0), fract(vPhase*5.0));
        totalEmissiveRadiance += gc * under * gills * (0.3 + pulse*0.7 + vNear*0.9) * (0.4 + 0.8*(1.0-uDay));
      }`,
    );
  };
  material.customProgramCacheKey = () => 'cmr-mushroom';
  mushroom = material;
  return material;
}

const PETAL_TINT =
  'float k = fract(vPhase*3.0); vec3 pc = k < 0.33 ? vec3(0.95,0.78,0.45) : (k < 0.66 ? vec3(0.62,0.42,0.95) : vec3(0.45,0.66,1.0));';

function petalMaterial(): MeshStandardMaterial {
  if (petal) return petal;
  const material = shared(
    new MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.4,
      metalness: 0.1,
      side: DoubleSide,
      transparent: true,
      opacity: 0.95,
    }),
  );
  material.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(
      shader,
      'vertexShader',
      '#include <common>',
      'attribute float aPhase; varying float vPhase; varying float vPet; uniform float uTime; uniform float uWind;',
    );
    appendChunk(
      shader,
      'vertexShader',
      '#include <begin_vertex>',
      `
      vPhase = aPhase; vPet = uv.y;
      { float sway = sin(uTime*1.6 + aPhase*6.283)*0.06*(0.4+uWind) * position.y; transformed.x += sway; transformed.z += sway*0.6; }`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <common>',
      'varying float vPhase; varying float vPet; uniform float uTime; uniform float uDay; uniform float uAurora;',
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <map_fragment>',
      `{ ${PETAL_TINT} diffuseColor.rgb = mix(pc*0.35, pc, vPet); }`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <emissivemap_fragment>',
      `
      { ${PETAL_TINT}
        float pulse = 0.5 + 0.5*sin(uTime*1.4 + vPhase*6.283);
        totalEmissiveRadiance += pc * (0.12 + 0.35*pulse) * (0.3 + 0.9*(1.0-uDay)) * (0.7 + 0.5*uAurora) * (0.3 + 0.7*vPet);
      }`,
    );
  };
  material.customProgramCacheKey = () => 'cmr-petal';
  petal = material;
  return material;
}

/** Bioluminescent mushrooms, clustered around the lake. Returns their glowing positions for fireflies. */
export function createMushrooms(
  ctx: BuildContext,
  count: number,
): { mesh: InstancedMesh; lights: Array<[number, number, number]> } {
  const { rnd } = ctx;
  const profile: Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    profile.push(new Vector2(0.02 + Math.sin(t * Math.PI * 0.5) * 0.48, 0.3 + Math.cos(t * Math.PI * 0.5) * 0.26));
  }
  profile.reverse();
  profile.push(new Vector2(0.4, 0.28), new Vector2(0.11, 0.3));
  const cap = new LatheGeometry(profile, 14);
  const stem = new CylinderGeometry(0.06, 0.1, 0.34, 8, 1).translate(0, 0.17, 0);
  const geometry = mergeGeometries([cap, stem], false);
  cap.dispose();
  stem.dispose();
  const mesh = new InstancedMesh(geometry, mushroomMaterial(), count);
  const phase = new Float32Array(count);
  const lights: Array<[number, number, number]> = [];
  const dummy = new Object3D();
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 25; tries++) {
    let x: number;
    let z: number;
    if (rnd() < 0.5) {
      const a = rnd() * TAU;
      const r = SITES.lake.r + 2 + rnd() * 40;
      x = SITES.lake.x + Math.cos(a) * r;
      z = SITES.lake.z + Math.sin(a) * r;
    } else {
      x = (rnd() * 2 - 1) * WORLD.bound;
      z = (rnd() * 2 - 1) * WORLD.bound;
    }
    if (!groundOk(ctx, x, z, { minNormalY: 0.75, maxHeight: ctx.params.water + 26, minAboveWater: 0.4 })) continue;
    const y = sampleHeight(ctx.hf, x, z);
    const scale = 0.5 + rnd() ** 1.6 * 2.4;
    dummy.position.set(x, y - 0.03, z);
    dummy.rotation.set((rnd() - 0.5) * 0.25, rnd() * TAU, (rnd() - 0.5) * 0.25);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    phase[placed++] = rnd();
    lights.push([x, y + scale * 0.4, z]);
  }
  mesh.count = placed;
  geometry.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1));
  mesh.receiveShadow = true;
  return { mesh, lights };
}

export function createFlowers(ctx: BuildContext, count: number): InstancedMesh {
  const { rnd } = ctx;
  const parts = Array.from({ length: 5 }, (_, i) =>
    new PlaneGeometry(0.16, 0.34, 1, 2)
      .translate(0, 0.17, 0)
      .rotateX(-0.75)
      .rotateY((i / 5) * TAU)
      .translate(0, 0.42, 0),
  );
  const stem = new CylinderGeometry(0.012, 0.02, 0.44, 5, 1).translate(0, 0.22, 0);
  const geometry = mergeGeometries([...parts, stem], false);
  for (const p of [...parts, stem]) p.dispose();
  const mesh = new InstancedMesh(geometry, petalMaterial(), count);
  const phase = new Float32Array(count);
  const dummy = new Object3D();
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 12; tries++) {
    const x = (rnd() * 2 - 1) * WORLD.bound;
    const z = (rnd() * 2 - 1) * WORLD.bound;
    if (!groundOk(ctx, x, z, { minNormalY: 0.8, maxHeight: ctx.snowLine - 8, minAboveWater: 0.8 })) continue;
    if (rnd() > 0.5 + 0.5 * Math.sin(x * 0.09 + 4.1) * Math.cos(z * 0.08 + 1.7)) continue;
    dummy.position.set(x, sampleHeight(ctx.hf, x, z), z);
    dummy.rotation.set(0, rnd() * TAU, 0);
    dummy.scale.setScalar(0.7 + rnd() * 1.1);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    phase[placed++] = rnd();
  }
  mesh.count = placed;
  geometry.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1));
  mesh.frustumCulled = false;
  return mesh;
}
