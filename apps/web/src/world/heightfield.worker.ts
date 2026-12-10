import { createHeightfield, fillHeightRows, makeHeightFn, type Heightfield } from '@cmr/core';

export interface HeightfieldRequest {
  seed: number;
  n: number;
}

export type HeightfieldMessage = { type: 'progress'; value: number } | { type: 'done'; heightfield: Heightfield };

const scope = self as unknown as Worker;

scope.onmessage = (event: MessageEvent<HeightfieldRequest>) => {
  const { seed, n } = event.data;
  const hf = createHeightfield(n);
  const fn = makeHeightFn(seed);
  const chunk = 16;
  for (let j = 0; j < n; j += chunk) {
    fillHeightRows(hf, fn, j, Math.min(n, j + chunk));
    scope.postMessage({ type: 'progress', value: Math.min(1, (j + chunk) / n) } satisfies HeightfieldMessage);
  }
  scope.postMessage({ type: 'done', heightfield: hf } satisfies HeightfieldMessage, [hf.data.buffer]);
};
