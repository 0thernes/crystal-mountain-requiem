import { clamp, mulberry32, sampleHeight, Simplex2, smoothstep, WORLD, type Heightfield } from '@cmr/core';
import { Mesh, MeshStandardMaterial, PlaneGeometry, RingGeometry } from 'three';
import { shared } from '../engine/dispose.ts';
import { appendChunk, replaceChunk } from '../engine/shaderPatch.ts';
import common from '../shaders/common.glsl?raw';
import color from '../shaders/terrain-color.glsl?raw';
import emissive from '../shaders/terrain-emissive.glsl?raw';
import pars from '../shaders/terrain-pars.glsl?raw';
import { shareUniforms } from './uniforms.ts';

let material: MeshStandardMaterial | null = null;

/** Standard PBR material with a procedural surface of unlimited detail. */
function terrainMaterial(): MeshStandardMaterial {
  if (material) return material;
  const mat = shared(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.06, envMapIntensity: 0.5 }));
  mat.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(shader, 'vertexShader', '#include <common>', 'varying vec3 vWPos; varying vec3 vWNormal;');
    appendChunk(
      shader,
      'vertexShader',
      '#include <begin_vertex>',
      'vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNormal = normalize(mat3(modelMatrix) * objectNormal);',
    );
    appendChunk(shader, 'fragmentShader', '#include <common>', `varying vec3 vWPos; varying vec3 vWNormal;\n${common}\n${pars}`);
    appendChunk(shader, 'fragmentShader', '#include <map_fragment>', color);
    appendChunk(
      shader,
      'fragmentShader',
      '#include <roughnessmap_fragment>',
      'roughnessFactor = mix(roughnessFactor, 0.38, snowf * 0.55 + goldv * 0.5 + wet * 0.6);',
    );
    replaceChunk(
      shader,
      'fragmentShader',
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      {
        float e = 0.07; vec2 p = wp.xz;
        float h0 = hdetail(p), hx = hdetail(p + vec2(e, 0.0)), hz = hdetail(p + vec2(0.0, e));
        float k = uRelief * (0.9 + 1.6 * slope) * (1.0 - snowf * 0.6);
        vec3 wN = normalize(vWNormal + vec3(-(hx - h0), 0.0, -(hz - h0)) * (k * 3.2 / e * 0.08));
        normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
      }`,
    );
    appendChunk(shader, 'fragmentShader', '#include <emissivemap_fragment>', emissive);
  };
  mat.customProgramCacheKey = () => 'cmr-terrain';
  material = mat;
  return mat;
}

export function createTerrainMesh(hf: Heightfield): Mesh {
  const segments = hf.n - 1;
  const geometry = new PlaneGeometry(WORLD.size, WORLD.size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position!;
  for (let i = 0; i < hf.n * hf.n; i++) position.setY(i, hf.data[i]!);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, terrainMaterial());
  mesh.receiveShadow = true;
  return mesh;
}

/** Distant silhouette ranges beyond the playable square. */
export function createFarRing(hf: Heightfield, seed: number): Mesh {
  const geometry = new RingGeometry(WORLD.farInner, WORLD.farOuter, 160, 14);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position!;
  const noise = new Simplex2(mulberry32(seed + 77));
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const t = (Math.hypot(x, z) - WORLD.farInner) / (WORLD.farOuter - WORLD.farInner);
    const edge = smoothstep(0, 0.12, t);
    const angle = Math.atan2(z, x);
    const n =
      0.5 +
      0.5 * noise.noise(Math.cos(angle) * 3.1, Math.sin(angle) * 3.1) +
      0.3 * noise.noise(x * 0.012, z * 0.012) +
      0.15 * Math.abs(noise.noise(x * 0.03, z * 0.03));
    const rim = sampleHeight(hf, clamp(x, -WORLD.half, WORLD.half), clamp(z, -WORLD.half, WORLD.half));
    let y = rim * (1 - edge) + edge * (10 + n * 95 * smoothstep(0, 0.5, t) + t * 40);
    // Where the ring overlaps the square's corners, sink it so the two surfaces do not z-fight.
    if (Math.abs(x) < WORLD.half && Math.abs(z) < WORLD.half) y = sampleHeight(hf, x, z) - 4;
    position.setY(i, y);
  }
  geometry.computeVertexNormals();
  return new Mesh(geometry, terrainMaterial());
}
