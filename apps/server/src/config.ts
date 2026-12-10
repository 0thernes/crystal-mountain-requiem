import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

export const VERSION: string = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
).version;

export interface Config {
  host: string;
  port: number;
  dataDir: string;
  /** Built client to serve, or null to run the API only. */
  staticDir: string | null;
  logLevel: string;
}

/** An empty variable counts as unset, hence `||` rather than `??` below. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT || 8787);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`Invalid PORT: ${env.PORT}`);
  const staticDir = env.STATIC_DIR ? resolve(env.STATIC_DIR) : resolve(REPO_ROOT, 'apps/web/dist');
  return {
    // Local only by default; set HOST=0.0.0.0 to expose on the network.
    host: env.HOST || '127.0.0.1',
    port,
    dataDir: resolve(env.DATA_DIR || resolve(REPO_ROOT, 'data')),
    staticDir: existsSync(staticDir) ? staticDir : null,
    logLevel: env.LOG_LEVEL || 'info',
  };
}
