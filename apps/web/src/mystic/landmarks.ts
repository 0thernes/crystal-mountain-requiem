import { sampleHeight, SITES, TAU } from '@cmr/core';
import type { Vector3 } from 'three';
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { shared } from '../engine/dispose.ts';
import { appendChunk, instanced } from '../engine/shaderPatch.ts';
import common from '../shaders/common.glsl?raw';
import type { BuildContext } from '../world/context.ts';
import { shareUniforms } from '../world/uniforms.ts';

let monolith: MeshStandardMaterial | null = null;
let stone: MeshStandardMaterial | null = null;
let spike: MeshPhysicalMaterial | null = null;

function monolithMaterial(): MeshStandardMaterial {
  if (monolith) return monolith;
  const material = shared(new MeshStandardMaterial({ color: 0x0b0714, roughness: 0.35, metalness: 0.55, envMapIntensity: 1.2 }));
  material.onBeforeCompile = (shader) => {
    shareUniforms(shader);
    appendChunk(
      shader,
      'vertexShader',
      '#include <common>',
      'varying vec3 vLocal; varying vec3 vWPos; varying vec3 vLN; attribute float aPhase; varying float vPhase;',
    );
    appendChunk(
      shader,
      'vertexShader',
      '#include <begin_vertex>',
      `vLocal = position; vPhase = aPhase; vLN = normal; { ${instanced('wp', 'vec4(transformed, 1.0)')} vWPos = (modelMatrix * wp).xyz; }`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <common>',
      `varying vec3 vLocal; varying vec3 vWPos; varying vec3 vLN; varying float vPhase; uniform float uTime; uniform vec3 uPlayer;\n${common}`,
    );
    appendChunk(
      shader,
      'fragmentShader',
      '#include <emissivemap_fragment>',
      `
      {
        vec2 cell = floor(vec2(vLocal.x*3.2, vLocal.y*2.6) + 10.0);
        float r = hash1(cell + vPhase*50.0);
        float glyph = step(0.62, r) * step(0.18, abs(fract(vLocal.x*3.2) - 0.5)) * step(0.12, abs(fract(vLocal.y*2.6)-0.5));
        float face = step(0.9, abs(vLN.z));
        float travel = fract(uTime*0.12 + vPhase - vLocal.y*0.045);
        float band = smoothstep(0.0, 0.1, travel) * smoothstep(0.35, 0.1, travel);
        float near = smoothstep(26.0, 5.0, distance(vWPos, uPlayer));
        vec3 gc = mix(vec3(0.95,0.72,0.32), vec3(0.4,0.6,1.0), step(0.5, fract(vPhase*3.0)));
        totalEmissiveRadiance += gc * glyph * face * (0.12 + band*0.9 + near*0.8);
        float edge = 1.0 - smoothstep(0.0, 0.05, min(abs(abs(vLocal.x)-1.0), abs(abs(vLocal.z)-0.4)));
        totalEmissiveRadiance += vec3(0.35,0.5,1.0) * edge * 0.25 * (0.5 + 0.5*sin(uTime + vLocal.y));
      }`,
    );
  };
  material.customProgramCacheKey = () => 'cmr-monolith';
  monolith = material;
  return material;
}

function ruinMaterial(): MeshStandardMaterial {
  if (stone) return stone;
  const material = shared(new MeshStandardMaterial({ color: 0x3a3450, roughness: 0.7, metalness: 0.25, envMapIntensity: 0.8 }));
  material.onBeforeCompile = (shader) => {
    appendChunk(
      shader,
      'fragmentShader',
      '#include <emissivemap_fragment>',
      '{ float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0); totalEmissiveRadiance += vec3(0.6,0.7,0.95) * rim * 0.35; }',
    );
  };
  material.customProgramCacheKey = () => 'cmr-ruin';
  stone = material;
  return material;
}

const spikeMaterial = () =>
  (spike ??= shared(
    new MeshPhysicalMaterial({
      color: 0x9fbcff,
      roughness: 0.15,
      metalness: 0.1,
      emissive: 0x3366ff,
      emissiveIntensity: 0.9,
      clearcoat: 1,
      envMapIntensity: 1.3,
    }),
  ));

export interface MonolithRing {
  group: Group;
  singularity: Group;
  ground: number;
}

/** Nine rune stones around a slowly turning singularity with its accretion disk. */
export function createMonolithRing(ctx: BuildContext): MonolithRing {
  const { rnd, hf } = ctx;
  const { x: cx, z: cz } = SITES.monolith;
  const ground = sampleHeight(hf, cx, cz);
  const geometry = new BoxGeometry(2, 14, 0.8);
  const stones = new InstancedMesh(geometry, monolithMaterial(), 9);
  const phase = new Float32Array(9);
  const dummy = new Object3D();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    dummy.position.set(cx + Math.cos(a) * 20, ground + 6.2, cz + Math.sin(a) * 20);
    dummy.rotation.set((rnd() - 0.5) * 0.08, -a + Math.PI / 2, (rnd() - 0.5) * 0.06);
    dummy.scale.set(1, 0.85 + rnd() * 0.4, 1);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
    phase[i] = rnd();
    ctx.colliders.add({ x: dummy.position.x, z: dummy.position.z, r: 1.1, top: ground + 15 });
  }
  geometry.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1));
  stones.castShadow = stones.receiveShadow = true;

  const plinth = new Mesh(
    new TorusGeometry(20, 0.45, 8, 72),
    new MeshStandardMaterial({ color: 0x1a1230, roughness: 0.5, metalness: 0.4, emissive: 0x332255, emissiveIntensity: 0.5 }),
  );
  plinth.rotation.x = Math.PI / 2;
  plinth.position.set(cx, ground + 0.15, cz);

  const core = new Mesh(new SphereGeometry(2.2, 48, 32), new MeshBasicMaterial({ color: 0x000000 }));
  const shellMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: BackSide,
    blending: AdditiveBlending,
    vertexShader:
      'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vP = mv.xyz; gl_Position = projectionMatrix*mv; }',
    fragmentShader: `${common}
      uniform float uTime; varying vec3 vN; varying vec3 vP;
      void main(){ vec3 V = normalize(-vP); float rim = pow(1.0 - abs(dot(V, vN)), 1.6);
        float sw = fbm3(vec3(vN.xz*3.0 + uTime*0.15, uTime*0.1));
        vec3 c = mix(vec3(0.2,0.45,1.0), vec3(0.8,0.4,1.0), sw); c = mix(c, vec3(1.0,0.8,0.45), smoothstep(0.7,0.95,sw));
        gl_FragColor = vec4(c * (0.5 + sw*0.6), rim * 0.7); }`,
  });
  shareUniforms(shellMaterial);
  const diskMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader:
      'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `${common}
      uniform float uTime; varying vec3 vPos;
      void main(){ float r = length(vPos.xy); float a = atan(vPos.y, vPos.x); float t = (r-2.8)/4.7;
        float spiral = fbm2(vec2(a*2.0 + t*9.0 - uTime*0.8, r*0.9 - uTime*0.4));
        float bands = 0.5 + 0.5*sin(r*6.0 - uTime*2.5 + spiral*6.0);
        float alpha = smoothstep(0.0, 0.15, t) * smoothstep(1.0, 0.45, t) * (0.35 + 0.65*bands) * (0.5 + spiral);
        vec3 c = mix(vec3(0.3,0.5,1.0), vec3(1.0,0.75,0.35), smoothstep(0.2,0.9,spiral));
        gl_FragColor = vec4(c, alpha*0.85); }`,
  });
  shareUniforms(diskMaterial);
  const disk = new Mesh(new RingGeometry(2.8, 7.5, 96, 1), diskMaterial);
  disk.rotation.x = -Math.PI / 2 + 0.35;
  disk.name = 'disk';

  const singularity = new Group();
  singularity.position.set(cx, ground + 10, cz);
  singularity.add(core, new Mesh(new SphereGeometry(3.4, 48, 32), shellMaterial), disk);
  const group = new Group();
  group.add(stones, plinth, singularity);
  return { group, singularity, ground };
}

export interface Ruin {
  group: Group;
  spin: number;
  bob: number;
  phase: number;
  baseY: number;
}

/** Broken colonnades drifting above the valley. */
export function createRuins(ctx: BuildContext): { group: Group; ruins: Ruin[] } {
  const { rnd, hf, params } = ctx;
  const group = new Group();
  const sites: Array<[number, number, number]> = [
    [SITES.ruins.x, SITES.ruins.z, 34],
    [SITES.ruins.x + 40, SITES.ruins.z - 30, 48],
    [SITES.lake.x + 25, SITES.lake.z + 20, 40],
  ];
  const material = ruinMaterial();
  const ruins = sites.map(([x, z, height], index) => {
    const g = new Group();
    g.position.set(x, Math.max(sampleHeight(hf, x, z), params.water) + height, z);
    const radius = 9 + index * 3;
    const arc = new Mesh(new TorusGeometry(radius, 0.9, 8, 48, Math.PI * (0.9 + rnd() * 0.6)), material);
    arc.rotation.set(Math.PI / 2, 0, rnd() * TAU);
    arc.castShadow = true;
    g.add(arc);
    const columns = 5 + Math.floor(rnd() * 4);
    for (let i = 0; i < columns; i++) {
      const a = (i / columns) * TAU + rnd() * 0.3;
      const h = 3 + rnd() * 6;
      const column = new Mesh(new CylinderGeometry(0.55, 0.7, h, 8), material);
      column.position.set(Math.cos(a) * radius, -h / 2 - rnd() * 3, Math.sin(a) * radius);
      column.rotation.set((rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3);
      column.castShadow = true;
      g.add(column);
      if (rnd() < 0.6) {
        const capital = new Mesh(new BoxGeometry(1.6, 0.5, 1.6), material);
        capital.position.set(Math.cos(a) * radius, -rnd() * 2, Math.sin(a) * radius);
        g.add(capital);
      }
    }
    for (let i = 0; i < 12; i++) {
      const rock = new Mesh(new DodecahedronGeometry(0.4 + rnd() * 1.2, 0), material);
      const a = rnd() * TAU,
        r = radius * (0.3 + rnd());
      rock.position.set(Math.cos(a) * r, -6 + rnd() * 12, Math.sin(a) * r);
      rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      g.add(rock);
    }
    group.add(g);
    return { group: g, spin: (rnd() - 0.5) * 0.04, bob: 0.2 + rnd() * 0.3, phase: rnd() * TAU, baseY: g.position.y };
  });
  return { group, ruins };
}

/** The ring portal. Passing through it moves you to the next build. */
export function createGate(ctx: BuildContext): { group: Group; center: Vector3; yaw: number } {
  const { x, z } = SITES.gate;
  const ground = sampleHeight(ctx.hf, x, z);
  const group = new Group();
  group.position.set(x, ground + 8.5, z);
  group.rotation.y = Math.atan2(-x, -z);
  const ring = new Mesh(
    new TorusGeometry(7.2, 0.75, 12, 96),
    new MeshStandardMaterial({
      color: 0x1d1636,
      roughness: 0.3,
      metalness: 0.7,
      emissive: 0x5533aa,
      emissiveIntensity: 0.6,
      envMapIntensity: 1.5,
    }),
  );
  ring.castShadow = true;
  group.add(ring);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const point = new Mesh(new ConeGeometry(0.3, 1.8, 5), spikeMaterial());
    point.position.set(Math.cos(a) * 8.1, Math.sin(a) * 8.1, 0);
    point.rotation.z = a - Math.PI / 2;
    group.add(point);
  }
  const portalMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `${common}
      uniform float uTime; varying vec2 vUv;
      void main(){ vec2 c = vUv - 0.5; float r = length(c)*2.0; float a = atan(c.y, c.x);
        float swirl = fbm2(vec2(a*1.5 + r*4.0 - uTime*0.6, r*3.0 - uTime*0.9));
        float stars = smoothstep(0.985, 1.0, hash1(floor(vec2(a*40.0, r*40.0 - uTime*4.0))));
        vec3 col = mix(vec3(0.05,0.03,0.12), vec3(0.25,0.4,1.0), swirl); col = mix(col, vec3(0.85,0.45,1.0), smoothstep(0.55,0.85,swirl)); col += stars*vec3(1.0,0.9,0.7);
        float edge = smoothstep(1.0, 0.82, r); float rim = smoothstep(0.75, 0.98, r) * smoothstep(1.0, 0.98, r);
        col += vec3(1.0,0.8,0.5) * rim * 2.0;
        gl_FragColor = vec4(col, edge * 0.95); }`,
  });
  shareUniforms(portalMaterial);
  group.add(new Mesh(new CircleGeometry(7, 64), portalMaterial));
  for (let i = 0; i < 4; i++) {
    const step = new Mesh(new BoxGeometry(6 - i * 0.8, 0.5, 2.2), ruinMaterial());
    step.position.set(0, -8.3 + i * 0.5, 4 + i * 1.6);
    group.add(step);
  }
  return { group, center: group.position.clone(), yaw: group.rotation.y };
}

/** Six pillars of light around the massif. */
export function createBeams(ctx: BuildContext): Group {
  const group = new Group();
  const colors = [0x55aaff, 0xaa55ff, 0xd4a84b];
  for (let i = 0; i < 6; i++) {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      uniforms: { uColor: { value: new Color(colors[i % 3]) } },
      vertexShader:
        'varying vec2 vUv; varying float vY; void main(){ vUv = uv; vY = position.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `${common}
        uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying float vY;
        void main(){ float n = fbm2(vec2(vUv.x*4.0, vY*0.08 - uTime*0.5));
          float fade = smoothstep(-40.0, -10.0, vY) * smoothstep(45.0, 5.0, vY); gl_FragColor = vec4(uColor * (0.5+n), (0.18 + n*0.35) * fade * 0.7); }`,
    });
    shareUniforms(material, { uColor: material.uniforms.uColor! });
    const a = (i / 6) * TAU + 0.4;
    const x = Math.cos(a) * 60,
      z = Math.sin(a) * 60;
    const beam = new Mesh(new CylinderGeometry(0.5, 0.9, 90, 12, 1, true), material);
    beam.position.set(x, sampleHeight(ctx.hf, x, z) + 40, z);
    group.add(beam);
  }
  return group;
}
