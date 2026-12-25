---
title: "SemanticMemory Corruption Detection and Auto-Recovery"
slug: "semantic-memory-corruption-recovery"
author: "gfrankgva"
status: "converged"
review-convergence: "2026-04-27T18:00:00Z"
review-iterations: 3
review-completed-at: "2026-04-27T18:00:00Z"
approved: true
approved-by: "JKHeadley"
approved-date: "2026-04-13"
approval-note: "Approved in PR #40 review — JKHeadley said 'Happy to land this as-is' with two non-blocking suggestions (quarantine + marker), both addressed."
parent-principle: "Self-Heal Before Notify — The Operator Hears Only When Self-Healing Fails"
---

# SemanticMemory Corruption Detection and Auto-Recovery

## Problem

`TopicMemory.open()` already has corruption detection with auto-rebuild from its JSONL append log. `SemanticMemory.open()` had no such protection — if `semantic.db` corrupts (disk error, unclean shutdown, etc.), the entire knowledge graph is permanently lost despite the JSONL source-of-truth being intact.

## Solution

Mirror TopicMemory's resilience pattern in SemanticMemory:

1. Run `PRAGMA integrity_check` after opening the DB
2. If corruption is detected, quarantine the corrupt DB (rename to `.corrupt.<timestamp>`) and write a JSON marker file for operator visibility
3. Open a fresh database. Read the JSONL journal in batches of 256 lines within one transaction. The event loop can run other work between batches. The caller waits for `open()` to finish before using the restored memory.
4. The default `autoRebuildMaxBytes` is 200 MiB. A healthy store logs a warning once per instance when the journal reaches 80 percent of a positive limit. Recovery includes journals exactly at the limit. Above it, the replacement database starts empty and the journal remains available for manual recovery. Zero removes the size limit and the warning.

## Decision Points

- **Preserve the original.** Renaming the damaged database keeps it available for inspection. If the rename fails, recovery stops and leaves the original file in place.
- **Marker files over event bus**: instar has no centralized event bus. Marker files (`.corrupt-recovery.<ts>.marker.json`) are scannable by monitoring without log tailing and survive process restarts.
- **Batched recovery.** The 200 MiB default bounds startup work. The warning at 80 percent gives the owner time to adjust the limit. One transaction keeps partial results private while the reader yields between batches. If the process stops during replay, SQLite rolls back all batches. A pending marker survives so the next `open()` retries from the beginning. The call waits until the transaction commits before exposing recovered data.
- **Corruption detection only at open()**: mid-session disk errors surface through SQLite's own error handling on individual queries. Full integrity scans are expensive and belong in the startup path, not the hot path.

## Files Changed

- `src/core/types.ts` — Add optional `autoRebuildMaxBytes` to `SemanticMemoryConfig`
- `src/memory/SemanticMemory.ts` — Add `quarantineCorruptDb()`, integrity check in `open()`, size-gated rebuild
- `tests/unit/semantic-memory-corruption-recovery.test.ts` — 11 contract tests covering all recovery paths

## Refinement (2026-05-23): probe must not misread a missing extension as corruption

The secondary probe-read MUST distinguish disk corruption from an unavailable
loadable extension. The probe runs before `initVectorSearch()` loads sqlite-vec, so
`SELECT * FROM entity_embeddings` (a vec0 *virtual* table) throws
`no such module: vec0` — which is an extension-availability signal, never page
corruption. Misclassifying it caused a quarantine + rebuild on every boot.

Contract additions:
- The probe excludes virtual tables (`sql NOT LIKE 'CREATE VIRTUAL TABLE%'`). Vector
  data lives in vec0 *shadow* tables (plain tables), which remain probed, so
  embedding-storage corruption is still detected.
- Any `no such module` error during the probe is treated as a missing loadable
  extension (skip + warn once, continue FTS5-only), never corruption.
- Failure to read `sqlite_master` itself remains genuine corruption.

Tests: `tests/unit/semantic-memory-vec0-probe.test.ts`.
