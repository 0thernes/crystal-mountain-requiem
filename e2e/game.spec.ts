import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

/** The subset of the debug handle (?debug) that the tests read. */
interface Probe {
  clock: number;
  building: boolean;
  player: { position: { x: number; y: number; z: number }; mode: string };
  current: { name: string; presetId: string };
  audio: { playing: boolean; songIndex: number };
  engine: {
    scene: { traverse(fn: (o: Record<string, unknown>) => void): void };
    renderer: { info: { memory: { geometries: number; textures: number } } };
  };
  world: { heightAt(x: number, z: number): number };
}

declare global {
  interface Window {
    __cmr: Probe;
  }
}

const IGNORED = [/Events scheduled inside of scheduled callbacks/, /GPU stall due to ReadPixels/];

function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message: ConsoleMessage) => {
    if ((message.type() === 'error' || message.type() === 'warning') && !IGNORED.some((p) => p.test(message.text()))) {
      problems.push(`${message.type()}: ${message.text().slice(0, 400)}`);
    }
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function enter(page: Page): Promise<void> {
  await page.goto('/?debug');
  // The software renderer on CI cannot keep up with more than the lightest tier.
  if (process.env.CI) await page.locator('#opt-quality').selectOption('3');
  await page.getByRole('button', { name: 'Enter the mountain' }).click();
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 150_000 });
  await expect(page.locator('#hud')).toBeVisible();
}

const probe = <T>(page: Page, read: (p: Probe) => T) => page.evaluate(`(${read.toString()})(window.__cmr)`) as Promise<T>;

/**
 * Waits for the simulation to advance. Game time, not wall time: the software renderer on CI draws
 * only a few frames a second, and each frame moves the world at most a twentieth of a second.
 */
async function passGameTime(page: Page, seconds: number): Promise<void> {
  const start = await probe(page, (a) => a.clock);
  await expect.poll(() => probe(page, (a) => a.clock), { timeout: 90_000 }).toBeGreaterThan(start + seconds);
}

const countPointLights = (page: Page) =>
  probe(page, (a) => {
    let n = 0;
    a.engine.scene.traverse((o) => {
      if (o.isPointLight) n++;
    });
    return n;
  });

const waterHeight = (page: Page) =>
  probe(page, (a) => {
    let y: number | null = null;
    a.engine.scene.traverse((o) => {
      const mesh = o as { geometry?: { parameters?: { width?: number } }; renderOrder?: number; position?: { y: number } };
      if (mesh.renderOrder === 2 && (mesh.geometry?.parameters?.width ?? 0) > 1000) y = mesh.position!.y;
    });
    return y;
  });

test('boots, renders and plays without console errors', async ({ page }) => {
  const problems = watchConsole(page);
  await enter(page);
  await passGameTime(page, 1);
  expect(await probe(page, (a) => a.audio.playing)).toBe(true);
  await expect(page.locator('#t-altitude')).not.toHaveText('0 m');
  await expect(page.locator('#track-title')).toHaveText('Crystal Void');
  await page.screenshot({ path: 'test-results/world.png' });
  expect(problems).toEqual([]);
});

test('every element id is unique, with every panel built', async ({ page }) => {
  await enter(page);
  // A duplicate id once let the canvas' full-screen CSS capture a panel accordion.
  const duplicates = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
  expect(duplicates).toEqual([]);
});

test('moves, walks on the ground, and spawns clear of obstacles', async ({ page }) => {
  await enter(page);
  const start = await probe(page, (a) => ({ ...a.player.position }));
  const travelled = async () => {
    const now = await probe(page, (a) => ({ ...a.player.position }));
    return Math.hypot(now.x - start.x, now.z - start.z);
  };
  await page.keyboard.down('KeyW');
  await expect.poll(travelled, { timeout: 90_000 }).toBeGreaterThan(4);
  await page.keyboard.up('KeyW');

  await page.keyboard.press('KeyG');
  expect(await probe(page, (a) => a.player.mode)).toBe('walk');
  const height = () => probe(page, (a) => a.player.position.y - a.world.heightAt(a.player.position.x, a.player.position.z));
  await expect.poll(height, { timeout: 90_000 }).toBeLessThan(3);
});

test('rebuilding frees what it replaces and the water slider moves the water', async ({ page }) => {
  const problems = watchConsole(page);
  await enter(page);
  const lights = await countPointLights(page);
  await page.keyboard.press('KeyB');
  const travel = async (name: string) => {
    await page.locator('#panel-world .preset', { hasText: name }).click();
    await expect(page.locator('#t-build')).toHaveText(name, { timeout: 120_000 });
    await expect.poll(() => probe(page, (a) => a.building)).toBe(false);
    await passGameTime(page, 1);
    return probe(page, (a) => ({ ...a.engine.renderer.info.memory }));
  };
  const first = await travel('Aurora Night');
  await travel('Tzimtzum');
  // The same world a second time must not hold more on the GPU than it did the first time.
  const again = await travel('Aurora Night');
  expect(again.geometries).toBeLessThanOrEqual(first.geometries);
  expect(again.textures).toBeLessThanOrEqual(first.textures);
  expect(await countPointLights(page)).toBe(lights);

  await page.locator('#panel-world .accordion-button', { hasText: 'Atmosphere' }).click();
  await page.locator('#param-water').fill('15');
  await expect.poll(() => waterHeight(page)).toBe(15);
  // The water moves at once; the shore life catches up on a rebuild, which the panel offers.
  const atmosphere = page.locator('#panel-world .accordion-item', { hasText: 'Atmosphere' });
  await expect(atmosphere.getByRole('button', { name: 'Rebuild to apply' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('journal, photo, gallery and share codes work end to end', async ({ page }) => {
  await enter(page);
  await page.keyboard.press('KeyJ');
  await expect(page.locator('#panel-journal')).toContainText('of 16 discoveries');
  const entry = page.locator('#panel-journal li', { hasText: 'Event Horizon' });
  await entry.getByRole('button', { name: 'Guide me' }).press('Enter');
  await expect(page.locator('#waypoint-label')).toContainText('Event Horizon');
  // The list was re-rendered; a keyboard player is still on the same button.
  await expect(entry.getByRole('button', { name: 'Guiding' })).toBeFocused();
  await page.keyboard.press('Escape');

  await page.keyboard.press('KeyP');
  const modal = page.locator('#photo-modal');
  await expect(modal).toBeVisible();
  await expect(page.locator('#photo-size')).toContainText('PNG');
  await page.locator('#photo-caption').fill('<img src=x onerror=alert(1)>');
  await page.getByRole('button', { name: 'Keep in gallery' }).click();
  await expect(page.locator('#toasts .toast').filter({ hasText: 'Kept in the gallery' })).toBeVisible();
  await modal.getByRole('button', { name: 'Close' }).click();
  await expect(modal).toBeHidden();

  await page.keyboard.press('KeyL');
  const gallery = page.locator('#panel-gallery');
  await expect(gallery.locator('img')).toHaveCount(1);
  // The caption is text, never markup.
  await expect(gallery.locator('figcaption span').first()).toHaveText('<img src=x onerror=alert(1)>');
  await gallery.getByRole('button', { name: /^Delete/ }).click();
  await expect(gallery.locator('img')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.keyboard.press('KeyB');
  await page.locator('#panel-world .accordion-button', { hasText: 'Share and save' }).click();
  const code = await page.getByLabel('Share code', { exact: true }).inputValue();
  expect(code.startsWith('CMR1.')).toBe(true);
  await page.getByLabel('Name for this world').fill('Kept ridge');
  await page.locator('#panel-world').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('#panel-world .library')).toContainText('Kept ridge');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('panel controls and channel names fit the screen', async ({ page }) => {
    await enter(page);
    await page.locator('[data-action="world"]').click();
    await page.locator('#panel-world .accordion-button', { hasText: 'Share and save' }).click();
    for (const name of ['Copy share code', 'Copy link']) {
      const button = page.getByRole('button', { name, exact: true });
      await expect(button).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: 'test-results/phone-share.png' });

    await page.keyboard.press('Escape');
    await page.locator('[data-action="mixer"]').click();
    await page.locator('#panel-mixer .accordion-button', { hasText: 'Channels' }).click();
    await expect(page.locator('#panel-mixer .collapsing')).toHaveCount(0);
    const lastSolo = page.getByRole('button', { name: 'Solo Ambience' });
    await lastSolo.scrollIntoViewIfNeeded();
    await expect(lastSolo).toBeInViewport({ ratio: 1 });
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.channel-name')]
        .filter((e) => e.scrollWidth > e.clientWidth)
        .map((e) => e.textContent),
    );
    expect(clipped).toEqual([]);
    await page.screenshot({ path: 'test-results/phone-mixer.png' });
  });
});

test('the mixer applies settings and survives a track change', async ({ page }) => {
  await enter(page);
  await page.keyboard.press('KeyX');
  const mixer = page.locator('#panel-mixer');
  await mixer.getByLabel('Repeat this piece').uncheck();
  await mixer.locator('.tracks button').nth(7).click();
  await expect(page.locator('#track-title')).toHaveText('Cosmos Unfolding');
  await expect(mixer.getByLabel('Repeat this piece')).not.toBeChecked();
  await mixer.locator('.accordion-button', { hasText: 'Channels' }).click();
  await mixer.getByRole('button', { name: 'Mute Percussion' }).click();
  await expect(mixer.getByRole('button', { name: 'Mute Percussion' })).toHaveAttribute('aria-pressed', 'true');
});
