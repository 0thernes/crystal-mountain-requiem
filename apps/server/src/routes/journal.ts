import type { DatabaseSync } from 'node:sqlite';
import { emptyProgress, mergeProgress, sanitizeProgress, type JournalRecord } from '@cmr/core';
import type { FastifyInstance } from 'fastify';

interface Row {
  player_id: string;
  progress: string;
  updated_at: string;
}

const playerParams = {
  type: 'object',
  required: ['playerId'],
  properties: { playerId: { type: 'string', format: 'uuid' } },
} as const;

export function journalRoutes(app: FastifyInstance, db: DatabaseSync): void {
  const one = db.prepare('SELECT * FROM journals WHERE player_id = ?');
  const upsert = db.prepare(
    `INSERT INTO journals (player_id, progress, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (player_id) DO UPDATE SET progress = excluded.progress, updated_at = excluded.updated_at`,
  );

  const read = (playerId: string): JournalRecord => {
    const row = one.get(playerId) as Row | undefined;
    return row
      ? { playerId, progress: sanitizeProgress(JSON.parse(row.progress)), updatedAt: row.updated_at }
      : { playerId, progress: emptyProgress(), updatedAt: new Date(0).toISOString() };
  };

  app.get<{ Params: { playerId: string } }>('/api/journal/:playerId', { schema: { params: playerParams } }, (request) =>
    read(request.params.playerId),
  );

  // Progress only ever grows, so the server merges instead of overwriting: devices cannot erase each other.
  app.put<{ Params: { playerId: string }; Body: { progress: object } }>(
    '/api/journal/:playerId',
    {
      bodyLimit: 64 * 1024,
      schema: {
        params: playerParams,
        body: {
          type: 'object',
          required: ['progress'],
          additionalProperties: false,
          properties: { progress: { type: 'object' } },
        },
      },
    },
    (request) => {
      const { playerId } = request.params;
      const progress = mergeProgress(read(playerId).progress, sanitizeProgress(request.body.progress));
      const updatedAt = new Date().toISOString();
      upsert.run(playerId, JSON.stringify(progress), updatedAt);
      return { playerId, progress, updatedAt } satisfies JournalRecord;
    },
  );
}
