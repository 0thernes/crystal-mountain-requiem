import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const port = 8788;
const dataDir = mkdtempSync(join(tmpdir(), 'cmr-e2e-'));

// A real GPU where one exists; software rendering on CI runners.
const gpuArgs = process.env.CI
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  : ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=default'];

// CI draws in software on two processors, so it gets a smaller window (still the desktop layout).
const viewport = process.env.CI ? { width: 800, height: 500 } : { width: 1280, height: 800 };

export default defineConfig({
  testDir: 'e2e',
  // Software rendering on CI draws only a few frames a second.
  timeout: process.env.CI ? 420_000 : 180_000,
  expect: { timeout: process.env.CI ? 90_000 : 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { args: [...gpuArgs, '--autoplay-policy=no-user-gesture-required'] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport } }],
  webServer: {
    command: 'node --no-warnings=ExperimentalWarning apps/server/src/main.ts',
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    env: { PORT: String(port), DATA_DIR: dataDir, LOG_LEVEL: 'warn' },
  },
});
