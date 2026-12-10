# ADR 0001: npm workspaces, and no build step for the server

**Status:** accepted (version 1.0.0)

## Context

The original game was one HTML file loading libraries from public CDNs. The rebuild needs tests, shared logic
between client and server, and a way to run without a network.

## Decision

- Three npm workspaces: `core` (pure logic), `web`, `server`.
- Core is consumed as TypeScript source. Vite compiles it for the browser; Node runs the server and core directly
  with built-in type stripping (stable since Node 24.12, enabled by default since 22.18).
- Consequently the code uses only erasable TypeScript syntax and explicit `.ts` import extensions.
- Libraries and fonts are bundled from npm instead of CDNs.

## Consequences

- No server compile step, no stale `dist` for core, one `tsconfig.base.json`.
- Node older than 22.18 cannot run the server.
- `node:sqlite` is still marked experimental before Node 25, so start scripts silence that one warning.
