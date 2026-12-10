import { expect, test, type Page } from '@playwright/test';

/** Runs a script against the game internals, which the ?debug handle exposes as `a`. */
const game = <T>(page: Page, body: string) => page.evaluate(`(() => { const a = window.__cmr; ${body} })()`) as Promise<T>;
const unlocked = (page: Page) => game<string[]>(page, 'return Object.keys(a.settings.journal.unlocked);');
/** Resolves once the game loop has certainly run since the call, however slow the renderer. */
const nextFrames = (page: Page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

async function enter(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?debug');
  // The software renderer on CI cannot keep up with more than the lightest tier.
  if (process.env.CI) await page.locator('#opt-quality').selectOption('3');
  await page.getByRole('button', { name: 'Enter the mountain' }).click();
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 150_000 });
  return errors;
}

test('reaching places and looking at wavefunctions fills the journal', async ({ page }) => {
  const errors = await enter(page);
  await game(page, 'const s = a.world.summit; a.player.place(s.x, s.y + 3, s.z, 0, 0);');
  await expect.poll(() => unlocked(page)).toContain('summit');

  // Face the singularity from outside the monolith ring and keep looking.
  await game(
    page,
    `const s = a.mystic.singularityCenter;
    a.player.place(s.x, s.y, s.z + 40, 0, 0);`,
  );
  await expect
    .poll(() => game<number>(page, 'return (a.settings.journal.collected.observer ?? []).length;'), { timeout: 90_000 })
    .toBeGreaterThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('measuring a shard reports anti-correlated results', async ({ page }) => {
  await enter(page);
  // Park the camera right in front of shard 0 and click the centre of the screen.
  await game(
    page,
    `const M = a.mystic.shards.mesh; const m = new M.matrix.constructor(); M.getMatrixAt(0, m);
     const x = m.elements[12], y = m.elements[13], z = m.elements[14];
     a.player.place(x, y, z + 6, 0, 0);`,
  );
  await nextFrames(page);
  const size = page.viewportSize()!;
  await page.mouse.click(size.width / 2, size.height / 2);
  const notice = page.locator('#toasts .toast').filter({ hasText: 'Its partner reads' });
  await expect(notice).toBeVisible();
  const text = (await notice.textContent())!;
  expect(/Measured up\. Its partner reads down|Measured down\. Its partner reads up/.test(text)).toBe(true);
  await expect.poll(() => unlocked(page)).toContain('entangle');
});

test('walking through the gate moves to the next mountain', async ({ page }) => {
  await enter(page);
  await page.keyboard.press('KeyG');
  // Eye height on the ground under the ring, which is how a walker arrives.
  await game(page, 'a.gateReadyAt = 0; const g = a.mystic.gateCenter; a.player.place(g.x, g.y - 6.8, g.z, 0, 0);');
  await expect(page.locator('#t-build')).toHaveText('Aurora Night', { timeout: 120_000 });
  expect(await unlocked(page)).toContain('gate');
});

test('cinematic flight starts and hands control back on movement', async ({ page }) => {
  await enter(page);
  await page.keyboard.press('KeyC');
  await expect(page.locator('#letterbox')).toHaveClass(/on/);
  await expect(page.locator('.hud-top')).toBeHidden();
  await page.waitForTimeout(1500);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyW');
  await expect(page.locator('#letterbox')).not.toHaveClass(/on/);
  await expect(page.locator('.hud-top')).toBeVisible();
});

test('a share link pasted into a running game travels there', async ({ page }) => {
  await enter(page);
  const code = 'CMR1.' + Buffer.from(JSON.stringify(['aurora', 'Linked ridge', []])).toString('base64url');
  await page.evaluate((hash) => (location.hash = hash), code);
  await expect(page.locator('#t-build')).toHaveText('Linked ridge', { timeout: 120_000 });
});

test('keys keep working after using a switch, and sliders keep their arrows', async ({ page }) => {
  await enter(page);
  const mixer = page.locator('#panel-mixer');
  await page.keyboard.press('KeyX');
  await expect(mixer).toBeVisible();
  await mixer.getByLabel('Repeat this piece').click();
  await page.keyboard.press('KeyX');
  await expect(mixer).toBeHidden();

  await page.keyboard.press('KeyB');
  await page.locator('#panel-world .accordion-button', { hasText: 'Atmosphere' }).click();
  const water = page.locator('#param-water');
  const code = page.getByLabel('Share code', { exact: true });
  const before = { water: await water.inputValue(), code: await code.inputValue() };
  const x = await game<number>(page, 'return a.player.position.x;');
  await water.press('ArrowRight');
  expect(await water.inputValue()).not.toBe(before.water);
  // The share code describes the world as it is now.
  await expect(code).not.toHaveValue(before.code);
  expect(await game<number>(page, 'return a.player.position.x;')).toBe(x);
});

test('resetting the performance leaves the mixer as it was', async ({ page }) => {
  await enter(page);
  await page.keyboard.press('KeyX');
  const mixer = page.locator('#panel-mixer');
  const section = mixer.locator('.accordion-button', { hasText: 'Performance' });
  await section.click();
  await mixer.locator('#perf-tempo').fill('1.3');
  await mixer.getByRole('button', { name: 'Reset performance' }).click();
  await expect(mixer.locator('#perf-tempo')).toHaveValue('1');
  await expect(section).toHaveAttribute('aria-expanded', 'true');
});

test('a gamepad can close the dialog it opened', async ({ page }) => {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    Object.assign(window, { padButtons: buttons });
    navigator.getGamepads = () => [{ connected: true, buttons, axes: [0, 0, 0, 0] } as unknown as Gamepad];
  });
  await enter(page);
  const press = async (index: number) => {
    await page.evaluate(`window.padButtons[${index}].pressed = true`);
    await nextFrames(page);
    await page.evaluate(`window.padButtons[${index}].pressed = false`);
    await nextFrames(page);
  };
  await press(9);
  await expect(page.locator('#help-modal')).toBeVisible();
  // Bootstrap ignores a close while the dialog is still fading in.
  await page.waitForTimeout(600);
  const height = () => game<number>(page, 'return a.player.position.y;');
  const before = await height();
  // B closes the dialog and is then held: it must not also make the flying player dive.
  await page.evaluate('window.padButtons[1].pressed = true');
  await expect(page.locator('#help-modal')).toBeHidden();
  const start = await game<number>(page, 'return a.clock;');
  await expect.poll(() => game<number>(page, 'return a.clock;'), { timeout: 90_000 }).toBeGreaterThan(start + 1);
  expect(await height()).toBeCloseTo(before, 1);
  // Once let go and pressed again, it descends as usual.
  await page.evaluate('window.padButtons[1].pressed = false');
  await nextFrames(page);
  await page.evaluate('window.padButtons[1].pressed = true');
  await expect.poll(height, { timeout: 90_000 }).toBeLessThan(before - 1);
});

test('no flight over a half-built mountain, and reflections follow the sky', async ({ page }) => {
  await enter(page);
  expect(await game<boolean>(page, "void a.loadBuild(a.current); a.act('film'); return a.film.active;")).toBe(false);
  await expect.poll(() => game<boolean>(page, 'return a.building;'), { timeout: 120_000 }).toBe(false);

  const environment = () => game<string>(page, 'return a.engine.scene.environment.uuid;');
  const before = await environment();
  await game(page, 'a.current.params.time = (a.current.params.time + 0.25) % 1;');
  await expect.poll(environment).not.toBe(before);
});

test('every mixer and lens slider opens where its setting is', async ({ page }) => {
  await enter(page);
  const wrong = await game<string[]>(
    page,
    `const { lens, mix } = a.settings;
     const expected = {
       'perf-tempo': mix.tempo, 'perf-transpose': mix.transpose, 'perf-humanize': mix.performance.humanize,
       'perf-expression': mix.performance.expression, 'ambience-level': mix.ambienceLevel,
     };
     for (const [k, v] of Object.entries(lens)) expected['lens-' + k] = v;
     for (const [k, v] of Object.entries(mix.master)) expected['master-' + k] = v;
     const faders = document.querySelectorAll('#panel-mixer .channel input[type=range]');
     Object.values(mix.channels).forEach((c, i) => (expected[i] = c.volume));
     return Object.entries(expected).flatMap(([id, v]) => {
       const input = document.getElementById(id) ?? faders[id];
       return Math.abs(Number(input.value) - v) > 1e-6 ? [id + ' shows ' + input.value + ', setting is ' + v] : [];
     });`,
  );
  expect(wrong).toEqual([]);
});

test('the third-person camera stays above the lake', async ({ page }) => {
  await enter(page);
  await page.keyboard.press('KeyV');
  await page.keyboard.press('KeyG');
  // On foot on the water, looking as far up as the view allows: the camera swings low behind.
  await game(page, 'a.player.place(-72, a.current.params.water + 0.35, 58, 0, 1.35);');
  const start = await game<number>(page, 'return a.clock;');
  await expect.poll(() => game<number>(page, 'return a.clock;'), { timeout: 90_000 }).toBeGreaterThan(start + 2);
  const above = await game<number>(page, 'return a.engine.camera.position.y - a.current.params.water;');
  expect(above).toBeGreaterThan(0.3);
});

test('the percussion climax plays without audio errors', async ({ page }) => {
  const errors = await enter(page);
  await game(page, 'return a.audio.playTrack(7);');
  await game(page, 'a.audio.seek(0.74);');
  await page.waitForTimeout(6000);
  expect(errors).toEqual([]);
});
