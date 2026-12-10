import { clamp, smoothstep } from '@cmr/core';
import { CanvasTexture, SRGBColorSpace } from 'three';

let glow: CanvasTexture | null = null;

/** Soft radial falloff used by every glow sprite. */
export function glowTexture(): CanvasTexture {
  if (glow) return glow;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
      const alpha = clamp(1 - smoothstep(0, 1, r), 0, 1) ** 1.8;
      image.data.set([255, 255, 255, Math.round(alpha * 255)], (y * size + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  glow = new CanvasTexture(canvas);
  glow.colorSpace = SRGBColorSpace;
  return glow;
}
