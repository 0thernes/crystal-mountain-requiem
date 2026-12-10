import { type Heightfield, WORLD } from '@cmr/core';
import { DataTexture, LinearFilter, Mesh, PlaneGeometry, RGBAFormat, ShaderMaterial, UnsignedByteType } from 'three';
import common from '../shaders/common.glsl?raw';
import sky from '../shaders/sky.glsl?raw';
import fragment from '../shaders/water.frag.glsl?raw';
import vertex from '../shaders/water.vert.glsl?raw';
import { shareUniforms, U } from './uniforms.ts';

/** Encodes heights into 16 bits (R = high, G = low) so the water shader can compute depth. */
function heightTexture(hf: Heightfield): DataTexture {
  const range = Math.max(1, hf.max - hf.min);
  const pixels = new Uint8Array(hf.n * hf.n * 4);
  for (let i = 0; i < hf.n * hf.n; i++) {
    const v = ((hf.data[i]! - hf.min) / range) * 255;
    const high = Math.floor(v);
    pixels.set([high, Math.floor((v - high) * 255), 0, 255], i * 4);
  }
  const texture = new DataTexture(pixels, hf.n, hf.n, RGBAFormat, UnsignedByteType);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createWater(hf: Heightfield, segments: number): Mesh {
  U.uHeightMap.value?.dispose();
  U.uHeightMap.value = heightTexture(hf);
  U.uHMin.value = hf.min;
  U.uHMax.value = hf.max;
  const geometry = new PlaneGeometry(WORLD.size * 4.2, WORLD.size * 4.2, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    vertexShader: vertex,
    fragmentShader: `${common}\n${sky}\n${fragment}`,
  });
  shareUniforms(material);
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = 2;
  return mesh;
}
