import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Each entry upgrades the schema by one version. Never edit a released entry; append a new one. */
const MIGRATIONS: readonly string[] = [
  `CREATE TABLE builds (
     id TEXT PRIMARY KEY,
     preset_id TEXT NOT NULL,
     name TEXT NOT NULL,
     params TEXT NOT NULL,
     delete_hash TEXT NOT NULL,
     created_at TEXT NOT NULL
   );
   CREATE TABLE photos (
     id TEXT PRIMARY KEY,
     caption TEXT NOT NULL,
     width INTEGER NOT NULL,
     height INTEGER NOT NULL,
     bytes INTEGER NOT NULL,
     delete_hash TEXT NOT NULL,
     created_at TEXT NOT NULL
   );
   CREATE TABLE journals (
     player_id TEXT PRIMARY KEY,
     progress TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE INDEX builds_created ON builds (created_at DESC);
   CREATE INDEX photos_created ON photos (created_at DESC);`,
];

export function openDatabase(dataDir: string): DatabaseSync {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'cmr.sqlite'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

export function schemaVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  return row.user_version;
}

function migrate(db: DatabaseSync): void {
  for (let v = schemaVersion(db); v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]!);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
}
