/** Wire types shared by the client and the server. */
import type { JournalProgress } from './journal.ts';
import type { WorldBuild } from './shareCode.ts';

export interface HealthResponse {
  status: 'ok';
  version: string;
  uptimeSeconds: number;
}

export interface BuildRecord extends WorldBuild {
  id: string;
  createdAt: string;
}

export interface CreatedBuild extends BuildRecord {
  /** Required to delete the record later. Shown once. */
  deleteToken: string;
}

export interface PhotoRecord {
  id: string;
  caption: string;
  width: number;
  height: number;
  bytes: number;
  createdAt: string;
}

export interface CreatedPhoto extends PhotoRecord {
  deleteToken: string;
}

export interface JournalRecord {
  playerId: string;
  progress: JournalProgress;
  updatedAt: string;
}

export interface ApiError {
  error: string;
  message: string;
}

export const LIMITS = {
  photoBytes: 25 * 1024 * 1024,
  buildName: 40,
  caption: 80,
} as const;
