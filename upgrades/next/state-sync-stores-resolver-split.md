# Internal: the stateSync stores map is built by its own tested function

<!-- bump: patch -->

## What Changed

The code in the server's startup that decides which replicated stores are switched on (the stateSync stores map every emitter and receiver reads) now lives in its own small module, `src/core/resolveStateSyncStores.ts`, with direct unit tests. It used to be an inline block in `src/commands/server.ts` that sat at the TypeScript compiler's control-flow size limit, so one more condition there broke the build. No change in behaviour: the same stores come back on and off for every configuration.

## What to Tell Your User

Nothing to tell: this changes nothing they see.

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| None (internal) | — |

## Evidence

- `tests/unit/resolveStateSyncStores.test.ts` pins the map for every switch on by itself, every switch off with and without a base map, the kill switches and a mixed case.
