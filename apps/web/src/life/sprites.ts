import { lerp, mulberry32, WORLD, type Random } from '@cmr/core';
import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { shareUniforms } from '../world/uniforms.ts';

export interface SpriteField {
  count: number;
  seed: number;
  size: [number, number];
  sizePow?: number;
  color: number;
  color2?: number;
  additive?: boolean;
  opacity?: number;
  drift?: [number, number, number];
  windAmount?: number;
  soft?: number;
  twinkle?: number;
  useFog?: boolean;
  fogTint?: boolean;
  pulse?: number;
  order?: number;
  /** Treat the placed y as a height above the ground, or above ground and water, wherever it drifts. */
  follow?: 'ground' | 'surface';
  place: (index: number, rnd: Random) => [number, number, number];
}

const vertexShader = /* glsl */ `
  attribute vec3 aPos; attribute float aSize; attribute vec4 aSeed;
  uniform float uTime; uniform float uWindTravel; uniform vec3 uDrift; uniform float uWindAmt; uniform float uBox;
  uniform sampler2D uHeightMap; uniform float uHMin; uniform float uHMax; uniform float uWater; uniform float uWorldSize;
  uniform float uFollow;
  uniform float uTwinkle; uniform float uPulse; uniform vec3 uPlayer;
  varying vec2 vUv; varying vec4 vSeed; varying float vDist; varying float vTw; varying float vNear;
  void main() {
    vUv = uv; vSeed = aSeed; float t = uTime;
    vec3 p = aPos;
    p += uDrift * vec3(sin(t*(0.25+aSeed.y*0.5) + aSeed.x*6.283), sin(t*(0.18+aSeed.z*0.35) + aSeed.y*6.283), cos(t*(0.22+aSeed.w*0.45) + aSeed.z*6.283));
    if (uWindAmt > 0.0) {
      float dx = uWindTravel * uWindAmt * (0.4 + aSeed.w);
      p.x = mod(p.x + dx + uBox*0.5, uBox) - uBox*0.5;
      p.z += sin(t*0.1 + aSeed.x*6.283) * uWindAmt * 4.0;
    }
    if (uFollow > 0.0) {
      vec4 h = texture2D(uHeightMap, clamp(p.xz / uWorldSize + 0.5, 0.0, 1.0));
      float ground = uHMin + (h.r + h.g / 255.0) * (uHMax - uHMin);
      p.y += uFollow > 1.5 ? max(ground, uWater) : ground;
    }
    vTw = mix(1.0, 0.55 + 0.45*sin(t*(1.0 + 3.0*aSeed.x) + aSeed.y*6.283), uTwinkle);
    float pulse = 1.0 + uPulse * sin(t*2.0 + aSeed.z*6.283);
    vNear = smoothstep(14.0, 3.0, distance(p, uPlayer));
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec4 mv = viewMatrix * vec4(p + (right*position.x + up*position.y) * aSize * pulse, 1.0);
    vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor; uniform vec3 uColor2; uniform float uOpacity; uniform float uSoft; uniform float uUseFog;
  uniform vec3 uFogColor; uniform float uFogDensity; uniform float uFogTint;
  varying vec2 vUv; varying vec4 vSeed; varying float vDist; varying float vTw; varying float vNear;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = pow(clamp(1.0 - d, 0.0, 1.0), uSoft);
    a += pow(clamp(1.0 - d*2.2, 0.0, 1.0), 2.0) * 0.5 * (1.0 - uFogTint);
    vec3 col = mix(uColor, uColor2, vSeed.x);
    if (uFogTint > 0.5) col = uFogColor * 1.35;
    float fogF = 1.0 - exp(-vDist*vDist*uFogDensity*uFogDensity);
    if (uUseFog > 0.5) a *= 1.0 - fogF*0.85;
    a *= vTw * uOpacity * (1.0 + vNear*0.5);
    gl_FragColor = vec4(col, a);
  }`;

/** A field of camera-facing motes drawn in a single call and animated on the GPU. */
export function createSprites(o: SpriteField): Mesh {
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position!);
  geometry.setAttribute('uv', quad.attributes.uv!);
  const position = new Float32Array(o.count * 3);
  const size = new Float32Array(o.count);
  const seed = new Float32Array(o.count * 4);
  const rnd = mulberry32(o.seed);
  for (let i = 0; i < o.count; i++) {
    position.set(o.place(i, rnd), i * 3);
    size[i] = lerp(o.size[0], o.size[1], rnd() ** (o.sizePow ?? 1));
    seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
  }
  geometry.setAttribute('aPos', new InstancedBufferAttribute(position, 3));
  geometry.setAttribute('aSize', new InstancedBufferAttribute(size, 1));
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
  geometry.instanceCount = o.count;
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: o.additive ? AdditiveBlending : NormalBlending,
    fog: false,
    vertexShader,
    fragmentShader,
    uniforms: {
      uColor: { value: new Color(o.color) },
      uColor2: { value: new Color(o.color2 ?? o.color) },
      uOpacity: { value: o.opacity ?? 1 },
      uDrift: { value: new Vector3(...(o.drift ?? [0.4, 0.3, 0.4])) },
      uWindAmt: { value: o.windAmount ?? 0 },
      uFollow: { value: o.follow === 'surface' ? 2 : o.follow === 'ground' ? 1 : 0 },
      uBox: { value: WORLD.size },
      uSoft: { value: o.soft ?? 1 },
      uTwinkle: { value: o.twinkle ?? 0.5 },
      uUseFog: { value: o.useFog ? 1 : 0 },
      uPulse: { value: o.pulse ?? 0 },
      uFogTint: { value: o.fogTint ? 1 : 0 },
    },
  });
  shareUniforms(material);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = o.order ?? 5;
  return mesh;
}
