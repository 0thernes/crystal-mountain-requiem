import { randomUUID } from 'node:crypto';
import { createReadStream, mkdirSync } from 'node:fs';
import { access, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { cleanText, LIMITS, type CreatedPhoto, type PhotoRecord } from '@cmr/core';
import type { FastifyInstance } from 'fastify';
import { forbidden, HttpError, notFound } from '../errors.ts';
import { readPngSize } from '../png.ts';
import { createDeleteToken, tokenMatches } from '../tokens.ts';
import { idParams, listQuery } from './schemas.ts';

interface Row {
  id: string;
  caption: string;
  width: number;
  height: number;
  bytes: number;
  delete_hash: string;
  created_at: string;
}

const toRecord = (row: Row): PhotoRecord => ({
  id: row.id,
  caption: row.caption,
  width: row.width,
  height: row.height,
  bytes: row.bytes,
  createdAt: row.created_at,
});

export function photoRoutes(app: FastifyInstance, db: DatabaseSync, dataDir: string): void {
  const dir = join(dataDir, 'photos');
  mkdirSync(dir, { recursive: true });
  // Ids are validated as UUIDs before reaching the file system, so this cannot escape `dir`.
  const fileFor = (id: string) => join(dir, `${id}.png`);

  const insert = db.prepare(
    'INSERT INTO photos (id, caption, width, height, bytes, delete_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const list = db.prepare('SELECT * FROM photos ORDER BY created_at DESC, rowid DESC LIMIT ?');
  const one = db.prepare('SELECT * FROM photos WHERE id = ?');
  const remove = db.prepare('DELETE FROM photos WHERE id = ?');
  const find = (id: string) => one.get(id) as Row | undefined;

  app.get<{ Querystring: { limit: number } }>('/api/photos', { schema: { querystring: listQuery } }, (request) =>
    (list.all(request.query.limit) as unknown as Row[]).map(toRecord),
  );

  // A plugin of its own scopes the image parser, so no other route will buffer a 25 MB body.
  app.register((upload, _options, done) => {
    upload.addContentTypeParser('image/png', { parseAs: 'buffer' }, (_request, body, parsed) => parsed(null, body));

    upload.post<{ Querystring: { caption?: string }; Body: Buffer }>(
      '/api/photos',
      {
        bodyLimit: LIMITS.photoBytes,
        config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
        schema: { querystring: { type: 'object', properties: { caption: { type: 'string', maxLength: 400 } } } },
      },
      async (request, reply) => {
        const body = request.body;
        const size = Buffer.isBuffer(body) ? readPngSize(body) : null;
        if (!size) throw new HttpError(415, 'not_png', 'Upload a PNG image with the content type image/png.');
        const { token, hash } = createDeleteToken();
        const record: PhotoRecord = {
          id: randomUUID(),
          caption: cleanText(request.query.caption, LIMITS.caption),
          ...size,
          bytes: body.length,
          createdAt: new Date().toISOString(),
        };
        await writeFile(fileFor(record.id), body, { flag: 'wx' });
        try {
          insert.run(record.id, record.caption, record.width, record.height, record.bytes, hash, record.createdAt);
        } catch (error) {
          await rm(fileFor(record.id), { force: true });
          throw error;
        }
        const created: CreatedPhoto = { ...record, deleteToken: token };
        return reply.code(201).send(created);
      },
    );
    done();
  });

  app.get<{ Params: { id: string } }>('/api/photos/:id/image', { schema: { params: idParams } }, async (request, reply) => {
    const row = find(request.params.id);
    if (!row) throw notFound('photo');
    await access(fileFor(row.id)).catch(() => {
      throw notFound('photo');
    });
    return reply
      .type('image/png')
      .header('cache-control', 'private, max-age=31536000, immutable')
      .header('content-length', row.bytes)
      .send(createReadStream(fileFor(row.id)));
  });

  app.delete<{ Params: { id: string } }>('/api/photos/:id', { schema: { params: idParams } }, async (request, reply) => {
    const row = find(request.params.id);
    if (!row) throw notFound('photo');
    if (!tokenMatches(request.headers['x-delete-token'], row.delete_hash)) throw forbidden();
    remove.run(row.id);
    await rm(fileFor(row.id), { force: true });
    return reply.code(204).send();
  });
}
