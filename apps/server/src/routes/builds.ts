import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { cleanText, findPreset, LIMITS, sanitizeParams, type BuildRecord, type CreatedBuild } from '@cmr/core';
import type { FastifyInstance } from 'fastify';
import { forbidden, HttpError, notFound } from '../errors.ts';
import { createDeleteToken, tokenMatches } from '../tokens.ts';
import { idParams, listQuery } from './schemas.ts';

interface Row {
  id: string;
  preset_id: string;
  name: string;
  params: string;
  delete_hash: string;
  created_at: string;
}

const toRecord = (row: Row): BuildRecord => ({
  id: row.id,
  presetId: row.preset_id,
  name: row.name,
  params: sanitizeParams(JSON.parse(row.params)),
  createdAt: row.created_at,
});

export function buildRoutes(app: FastifyInstance, db: DatabaseSync): void {
  const insert = db.prepare(
    'INSERT INTO builds (id, preset_id, name, params, delete_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const list = db.prepare('SELECT * FROM builds ORDER BY created_at DESC, rowid DESC LIMIT ?');
  const one = db.prepare('SELECT * FROM builds WHERE id = ?');
  const remove = db.prepare('DELETE FROM builds WHERE id = ?');
  const find = (id: string) => one.get(id) as Row | undefined;

  app.get<{ Querystring: { limit: number } }>('/api/builds', { schema: { querystring: listQuery } }, (request) =>
    (list.all(request.query.limit) as unknown as Row[]).map(toRecord),
  );

  app.post<{ Body: { presetId: string; name: string; params: object } }>(
    '/api/builds',
    {
      schema: {
        body: {
          type: 'object',
          required: ['presetId', 'name', 'params'],
          additionalProperties: false,
          properties: {
            presetId: { type: 'string', maxLength: 40 },
            name: { type: 'string', maxLength: 200 },
            params: { type: 'object' },
          },
        },
      },
    },
    (request, reply) => {
      const preset = findPreset(request.body.presetId);
      if (!preset) throw new HttpError(400, 'unknown_preset', 'Unknown preset id.');
      const name = cleanText(request.body.name, LIMITS.buildName);
      if (!name) throw new HttpError(400, 'invalid_name', 'Give the world a name.');
      const params = sanitizeParams(request.body.params, preset.params);
      const { token, hash } = createDeleteToken();
      const record: BuildRecord = { id: randomUUID(), presetId: preset.id, name, params, createdAt: new Date().toISOString() };
      insert.run(record.id, record.presetId, record.name, JSON.stringify(params), hash, record.createdAt);
      const created: CreatedBuild = { ...record, deleteToken: token };
      return reply.code(201).send(created);
    },
  );

  app.get<{ Params: { id: string } }>('/api/builds/:id', { schema: { params: idParams } }, (request) => {
    const row = find(request.params.id);
    if (!row) throw notFound('world');
    return toRecord(row);
  });

  app.delete<{ Params: { id: string } }>('/api/builds/:id', { schema: { params: idParams } }, (request, reply) => {
    const row = find(request.params.id);
    if (!row) throw notFound('world');
    if (!tokenMatches(request.headers['x-delete-token'], row.delete_hash)) throw forbidden();
    remove.run(row.id);
    return reply.code(204).send();
  });
}
