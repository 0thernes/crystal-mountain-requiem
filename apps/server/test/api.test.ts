import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PRESETS, type CreatedBuild, type CreatedPhoto } from '@cmr/core';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { readPngSize } from '../src/png.ts';

/** A valid 1×1 PNG. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

let app: FastifyInstance;
let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'cmr-test-'));
  const web = join(dir, 'web');
  await import('node:fs/promises').then((fs) => fs.mkdir(web));
  await writeFile(join(web, 'index.html'), '<!doctype html><title>mountain</title>');
  app = await buildApp({ dataDir: join(dir, 'data'), staticDir: web });
});

afterAll(async () => {
  await app.close();
  await rm(dir, { recursive: true, force: true });
});

describe('health and static files', () => {
  it('reports health with security headers', async () => {
    const res = await app.inject({ url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('ok');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('serves the client and falls back to it for page navigations only', async () => {
    expect((await app.inject({ url: '/' })).body).toContain('mountain');
    const page = await app.inject({ url: '/anywhere', headers: { accept: 'text/html' } });
    expect(page.body).toContain('mountain');
    const api = await app.inject({ url: '/api/nope', headers: { accept: 'text/html' } });
    expect(api.statusCode).toBe(404);
    expect(api.json().error).toBe('not_found');
  });

  it('serves files from a client rebuilt while the server runs', async () => {
    await writeFile(join(dir, 'web', 'rebuilt-3f9a.js'), 'export {};');
    const res = await app.inject({ url: '/rebuilt-3f9a.js' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('javascript');
    expect((await app.inject({ url: '/missing.js' })).statusCode).toBe(404);
  });
});

describe('worlds', () => {
  it('creates, lists, reads and deletes a world', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/builds',
      payload: { presetId: 'void', name: '  Quiet peak  ', params: { ...PRESETS[1]!.params, water: 999 } },
    });
    expect(created.statusCode).toBe(201);
    const build = created.json<CreatedBuild>();
    expect(build.name).toBe('Quiet peak');
    expect(build.params.water).toBe(22);

    const list = await app.inject({ url: '/api/builds' });
    expect(list.json().map((b: { id: string }) => b.id)).toContain(build.id);
    expect(list.json()[0]).not.toHaveProperty('deleteToken');

    expect((await app.inject({ url: `/api/builds/${build.id}` })).statusCode).toBe(200);
    const wrong = await app.inject({ method: 'DELETE', url: `/api/builds/${build.id}`, headers: { 'x-delete-token': 'no' } });
    expect(wrong.statusCode).toBe(403);
    const right = await app.inject({
      method: 'DELETE',
      url: `/api/builds/${build.id}`,
      headers: { 'x-delete-token': build.deleteToken },
    });
    expect(right.statusCode).toBe(204);
    expect((await app.inject({ url: `/api/builds/${build.id}` })).statusCode).toBe(404);
  });

  it('rejects bad input', async () => {
    const bad = async (payload: object) => (await app.inject({ method: 'POST', url: '/api/builds', payload })).statusCode;
    expect(await bad({ presetId: 'nope', name: 'x', params: {} })).toBe(400);
    expect(await bad({ presetId: 'void', name: '   ', params: {} })).toBe(400);
    expect(await bad({ presetId: 'void', name: 'x' })).toBe(400);
    expect((await app.inject({ url: '/api/builds/..%2F..%2Fetc' })).statusCode).toBe(400);
    expect((await app.inject({ url: '/api/builds?limit=1000' })).statusCode).toBe(400);
  });
});

describe('photos', () => {
  it('stores a PNG, serves it back byte-for-byte and deletes it', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/photos?caption=Summit',
      headers: { 'content-type': 'image/png' },
      payload: PNG,
    });
    expect(res.statusCode).toBe(201);
    const photo = res.json<CreatedPhoto>();
    expect(photo).toMatchObject({ caption: 'Summit', width: 1, height: 1, bytes: PNG.length });

    const image = await app.inject({ url: `/api/photos/${photo.id}/image` });
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.rawPayload.equals(PNG)).toBe(true);

    const del = await app.inject({
      method: 'DELETE',
      url: `/api/photos/${photo.id}`,
      headers: { 'x-delete-token': photo.deleteToken },
    });
    expect(del.statusCode).toBe(204);
    expect(await readdir(join(dir, 'data', 'photos'))).toEqual([]);
  });

  it('refuses anything that is not a complete PNG', async () => {
    const send = (type: string, payload: Buffer) =>
      app.inject({ method: 'POST', url: '/api/photos', headers: { 'content-type': type }, payload });
    expect((await send('image/png', Buffer.from('<script>alert(1)</script>'.repeat(4)))).statusCode).toBe(415);
    expect((await send('image/png', PNG.subarray(0, PNG.length - 4))).statusCode).toBe(415);
    expect((await send('image/jpeg', PNG)).statusCode).toBe(415);
    expect(readPngSize(Buffer.alloc(10))).toBeNull();
  });
});

describe('hardening', () => {
  it('only the photo upload accepts image bodies', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/builds',
      headers: { 'content-type': 'image/png' },
      payload: PNG,
    });
    expect(res.statusCode).toBe(415);
  });

  it('names a rate limit as one', async () => {
    const limited = await buildApp({ dataDir: join(dir, 'limited'), rateLimit: 1 });
    await limited.inject({ url: '/api/health' });
    const res = await limited.inject({ url: '/api/health' });
    expect(res.statusCode).toBe(429);
    expect(res.json().error).toBe('rate_limited');
    await limited.close();
  });

  it('treats an empty setting as unset', () => {
    expect(loadConfig({ PORT: '' }).port).toBe(8787);
    // An empty host would otherwise listen on every network interface.
    expect(loadConfig({ HOST: '' }).host).toBe('127.0.0.1');
    expect(loadConfig({ PORT: '0' }).port).toBe(0);
    expect(() => loadConfig({ PORT: 'abc' })).toThrow('Invalid PORT');
  });
});

describe('journal sync', () => {
  it('merges progress from two devices without losing anything', async () => {
    const player = randomUUID();
    const put = (progress: object) => app.inject({ method: 'PUT', url: `/api/journal/${player}`, payload: { progress } });
    await put({ unlocked: { photo: 200 }, collected: { resonance: ['a'] } });
    const second = await put({ unlocked: { photo: 100, gate: 50 }, collected: { resonance: ['b'] } });
    expect(second.json().progress).toEqual({ unlocked: { gate: 50, photo: 100 }, collected: { resonance: ['a', 'b'] } });
    const read = await app.inject({ url: `/api/journal/${player}` });
    expect(read.json().progress.unlocked.photo).toBe(100);
  });

  it('validates the player id', async () => {
    expect((await app.inject({ url: '/api/journal/not-a-uuid' })).statusCode).toBe(400);
  });
});
