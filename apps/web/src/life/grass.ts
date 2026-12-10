import { sampleHeight, TAU, WORLD } from '@cmr/core';
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import { appendChunk, replaceChunk } from '../engine/shaderPatch.ts';
import { groundOk, type BuildContext } from '../world/context.ts';
import { shareUniforms } from '../world/uniforms.ts';

/** A tapering blade, four segments tall, pointing up from the origin. */
function bladeGeometry(): BufferGeometry {
  const rows = 4;
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < rows; k++) {
    const y = k / rows;
    const half = 0.05 * (1 - y * 0.85);
    position.push(-half, y, 0, half, y, 0);
    normal.push(0, 0.6, 0.8, 0, 0.6, 0.8);
    uv.push(0, y, 1, y);
  }
  position.push(0, 1, 0);
  normal.push(0, 0.6, 0.8);
  uv.push(0.5, 1);
  for (let k = 0; k < rows - 1; k++) {
    const a = k * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  index.push((rows - 1) * 2, (rows - 1) * 2 + 1, rows * 2);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

function grassMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(
      shader,
      'vertexShader',
      '#include <common>',
      'attribute vec3 aSeed; varying vec3 vSeed; varying float vT; uniform float uTime; uniform float uWind;',
    );
    appendChunk(shader, 'vertexShader', '#include <begin_vertex>', 'vSeed = aSeed; vT = uv.y;');
    replaceChunk(
      shader,
      'vertexShader',
      '#include <project_vertex>',
      `
      vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      {
        float y = uv.y;
        float ph = uTime*1.5 + mvPosition.x*0.13 + mvPosition.z*0.09 + aSeed.x*6.283;
        float sway = (sin(ph) + 0.45*sin(ph*2.3 + aSeed.y*3.0)) * y*y * (0.22 + uWind*0.9) * (0.6 + aSeed.z*0.8);
        mvPosition.xz += vec2(sway, sway*0.55);
      }
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <common>',
      'varying vec3 vSeed; varying float vT; uniform float uAurora; uniform float uDay; uniform float uTime;',
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <map_fragment>',
      `
      vec3 baseC = vec3(0.09,0.13,0.24);
      vec3 tipC = mix(vec3(0.58,0.68,0.92), mix(vec3(0.66,0.52,0.94), vec3(0.88,0.75,0.46), step(0.7, vSeed.y)), step(0.45, vSeed.y));
      diffuseColor.rgb = mix(baseC, tipC, pow(vT, 1.4)) * (0.8 + 0.4*vSeed.z);`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <emissivemap_fragment>',
      `
      float glowF = uAurora * (1.0 - uDay) * (0.5 + 0.5*sin(uTime*0.8 + vSeed.x*6.283));
      totalEmissiveRadiance += tipC * pow(vT, 3.0) * glowF * 0.55;`,
    );
  };
  material.customProgramCacheKey = () => 'cmr-grass';
  return material;
}

export function createGrass(ctx: BuildContext, count: number): InstancedMesh {
  const { rnd } = ctx;
  const geometry = bladeGeometry();
  const mesh = new InstancedMesh(geometry, grassMaterial(), count);
  const seed = new Float32Array(count * 3);
  const dummy = new Object3D();
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 8; tries++) {
    const x = (rnd() * 2 - 1) * WORLD.bound;
    const z = (rnd() * 2 - 1) * WORLD.bound;
    if (!groundOk(ctx, x, z, { minNormalY: 0.7, maxHeight: ctx.snowLine - 2 })) continue;
    const patch = 0.5 + 0.5 * Math.sin(x * 0.06 + 1.3) * Math.cos(z * 0.05);
    if (rnd() > 0.35 + patch * 0.65) continue;
    dummy.position.set(x, sampleHeight(ctx.hf, x, z) - 0.05, z);
    dummy.rotation.set((rnd() - 0.5) * 0.35, rnd() * TAU, (rnd() - 0.5) * 0.35);
    // Knee to waist high, so walkers can see over it.
    dummy.scale.set(1.8, 0.5 + rnd() * 0.9, 1.8);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    seed.set([rnd(), rnd(), rnd()], placed * 3);
    placed++;
  }
  mesh.count = placed;
  // Remember how many blades exist: thinning for performance must never exceed it.
  mesh.userData.placed = placed;
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seed, 3));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}
