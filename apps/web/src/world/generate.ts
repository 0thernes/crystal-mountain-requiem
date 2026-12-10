import { buildHeightfield, type Heightfield } from '@cmr/core';
import type { HeightfieldMessage, HeightfieldRequest } from './heightfield.worker.ts';

/** Computes the heightfield off the main thread, falling back to the main thread if workers fail. */
export function generateHeightfield(request: HeightfieldRequest, onProgress: (value: number) => void): Promise<Heightfield> {
  const fallback = () => buildHeightfield(request.seed, request.water, request.n);
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./heightfield.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve(fallback());
      return;
    }
    worker.onmessage = (event: MessageEvent<HeightfieldMessage>) => {
      if (event.data.type === 'progress') onProgress(event.data.value);
      else {
        worker.terminate();
        resolve(event.data.heightfield);
      }
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(fallback());
    };
    worker.postMessage(request);
  });
}
