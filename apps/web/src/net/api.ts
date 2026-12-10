import type {
  ApiError,
  BuildRecord,
  CreatedBuild,
  CreatedPhoto,
  HealthResponse,
  JournalProgress,
  JournalRecord,
  PhotoRecord,
  WorldBuild,
} from '@cmr/core';

/** Thrown with a message that can be shown to the player as-is. */
export class ApiFailure extends Error {}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, signal: AbortSignal.timeout(15000) });
  } catch {
    throw new ApiFailure('The server is not reachable. Start it with "npm run dev" or "npm start".');
  }
  if (response.status === 204) return undefined as T;
  const type = response.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) throw new ApiFailure('This copy is running without its server.');
  const body = (await response.json()) as T | ApiError;
  if (!response.ok) throw new ApiFailure((body as ApiError).message ?? `Request failed (${response.status}).`);
  return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/** Optional server features. The game is fully playable without them. */
export const api = {
  health: () => request<HealthResponse>('/api/health'),
  listBuilds: () => request<BuildRecord[]>('/api/builds'),
  saveBuild: (build: WorldBuild) => request<CreatedBuild>('/api/builds', json('POST', build)),
  deleteBuild: (id: string, token: string) =>
    request<void>(`/api/builds/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { 'x-delete-token': token } }),
  listPhotos: () => request<PhotoRecord[]>('/api/photos'),
  uploadPhoto: (blob: Blob, caption: string) =>
    request<CreatedPhoto>(`/api/photos?caption=${encodeURIComponent(caption)}`, {
      method: 'POST',
      headers: { 'content-type': 'image/png' },
      body: blob,
    }),
  deletePhoto: (id: string, token: string) =>
    request<void>(`/api/photos/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { 'x-delete-token': token } }),
  photoUrl: (id: string) => `/api/photos/${encodeURIComponent(id)}/image`,
  syncJournal: (playerId: string, progress: JournalProgress) =>
    request<JournalRecord>(`/api/journal/${encodeURIComponent(playerId)}`, json('PUT', { progress })),
};
