# HTTP API

Optional: the game works fully without it. Types are in `packages/core/src/api.ts`. Errors are
`{ "error": "code", "message": "readable text" }`.

| Method and path              | Body                         | Success                            | Notes                              |
| ---------------------------- | ---------------------------- | ---------------------------------- | ---------------------------------- |
| `GET /api/health`            |                              | `{status, version, uptimeSeconds}` |                                    |
| `GET /api/builds?limit=30`   |                              | `BuildRecord[]`                    | newest first, limit 1–100          |
| `POST /api/builds`           | `{presetId, name, params}`   | 201 `CreatedBuild`                 | params are clamped to their ranges |
| `GET /api/builds/:id`        |                              | `BuildRecord`                      |                                    |
| `DELETE /api/builds/:id`     | header `x-delete-token`      | 204                                | 403 with a wrong token             |
| `GET /api/photos?limit=30`   |                              | `PhotoRecord[]`                    |                                    |
| `POST /api/photos?caption=…` | raw `image/png`, up to 25 MB | 201 `CreatedPhoto`                 | 30 uploads a minute                |
| `GET /api/photos/:id/image`  |                              | PNG                                |                                    |
| `DELETE /api/photos/:id`     | header `x-delete-token`      | 204                                |                                    |
| `GET /api/journal/:playerId` |                              | `JournalRecord`                    | player id is a UUID                |
| `PUT /api/journal/:playerId` | `{progress}`                 | merged `JournalRecord`             | merge never removes progress       |

The `deleteToken` is returned once, on creation. Only its SHA-256 hash is stored.

Each client may make 600 requests a minute; beyond that the answer is 429 `rate_limited`.

There are no accounts: anyone who can reach the server can add and read content. Keep it on your own machine or
network, or put it behind authentication (see [DEPLOYMENT.md](DEPLOYMENT.md)).
