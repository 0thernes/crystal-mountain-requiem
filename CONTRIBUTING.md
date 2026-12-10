# Contributing

## Setup

`npm install`, then `npm run dev` (client on 5173, API on 8787).

## Before you push

`npm run verify` must pass. For anything visible or interactive, also `npm run build && npm run e2e`.
Add `?debug` to the address to reach the running game as `window.__cmr`.

## Conventions

- Pure logic goes in `packages/core` with a test; screen and sound stay in `apps/web`.
- Only erasable TypeScript (no enums or parameter properties) and `.ts` import extensions.
- Never create DOM from user text with `innerHTML`; use the `h` helper.
- Do not add or remove lights at runtime.
- Interface text: sentence case, plain verbs, and an action keeps one name everywhere.

## Common changes

- **A new build:** add a preset in `packages/core/src/presets.ts`.
- **A new piece:** see [docs/AUDIO.md](docs/AUDIO.md).
- **A new discovery:** add it to `DISCOVERIES` in `journal.ts`, record it in `App` or `JournalTracker`, and
  update the count in the end-to-end test.
