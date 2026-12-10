import { mulberry32 } from '@cmr/core';
import { BufferAttribute, BufferGeometry, LineSegments, type Scene, ShaderMaterial } from 'three';
import { shareUniforms } from './uniforms.ts';

const DROPS = 2600;
const BOX = 60;
const HEIGHT = 40;

/** Rain streaks that fall in a box following the camera, slanted by the wind. */
export function createRain(scene: Scene): LineSegments {
  const rnd = mulberry32(99);
  const seed = new Float32Array(DROPS * 2 * 3);
  const end = new Float32Array(DROPS * 2);
  for (let i = 0; i < DROPS; i++) {
    const s = [rnd(), rnd(), rnd()];
    seed.set([...s, ...s], i * 6);
    end[i * 2 + 1] = 1;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(seed, 3));
  geometry.setAttribute('aEnd', new BufferAttribute(end, 1));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aEnd; uniform float uTime; uniform float uWind; uniform float uWindTravel; uniform vec3 uCamPos;
      varying float vA;
      void main() {
        float speed = 26.0 + position.x * 10.0;
        vec3 p = vec3(position.x * ${BOX.toFixed(1)}, position.y * ${HEIGHT.toFixed(1)}, position.z * ${BOX.toFixed(1)});
        p.y = mod(p.y - uTime * speed, ${HEIGHT.toFixed(1)});
        p.x = mod(p.x + uWindTravel * 6.0 - uCamPos.x, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + uCamPos.x;
        p.z = mod(p.z - uCamPos.z, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + uCamPos.z;
        p.y += uCamPos.y - ${(HEIGHT / 2).toFixed(1)};
        p += vec3(uWind * 0.25, 1.0, 0.0) * aEnd * 0.9;
        vA = 1.0 - aEnd;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uRain; varying float vA;
      void main() { gl_FragColor = vec4(0.65, 0.72, 0.95, (0.08 + 0.28 * vA) * clamp(uRain * 1.4, 0.0, 1.0)); }`,
  });
  shareUniforms(material);
  const rain = new LineSegments(geometry, material);
  rain.frustumCulled = false;
  rain.visible = false;
  rain.renderOrder = 7;
  scene.add(rain);
  return rain;
}
