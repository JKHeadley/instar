# Side-Effects Review — request-tracking fold stops repeating work

**Version / slug:** `intent-fold-repeat-fix`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `Claude Opus 5.5 fresh-context reviewer subagent, Small Failures session (two passes, 8 Dec)`

## Summary of the change

CMT-2921, the first of two repair PRs (Chief 78585766). `IntentStore.fold()` runs on the main thread. Intake calls it up to five times per message, IntentReview about eight times per pass, and runtime calls it for spend rows and revokes. Every call did three wasteful things:
1. It re-read the peer journals through `loadReplicas`. Production wired that to `ReplicatedPeerStreamReader.loadAllOriginRecords`, which reads this machine's own stream too: about 10 MB on the Studio, parsed, validated and structured-cloned, only for IntentStore to discard every own-origin row. Each own append also changed the reader's file stamp, so its cache never hit on this path.
2. For `fold(true)`, it built the cache key by `JSON.stringify`-ing every record (about 11 ms on 6.3k records).
3. `fold(false)` re-read peers even though its cache key ignored them.

The fix:
- The reader gains `loadPeerOriginRecords(store)`, which reads peer replica streams only and has its own cache key. The intent wiring in server.ts uses it.
- IntentStore keeps the last peer read. `fold(false)` reuses it (reading once if there is none); `fold(true)` re-reads it.
- The fold cache key is the own-generation counter plus a sha256 over each peer row's key and write time.

PR 2 (same date) moves the remaining full fold off the main thread.

## Decision-point inventory

None. No gate, refusal or judgment is added or changed. This is a read-path cost change with the same results.

## 1. Over-block

None: nothing blocks.

## 2. Under-block

None: nothing blocks.

## 3. Level-of-abstraction fit

The waste was at two layers, and each is fixed where it lives:
- The reader is the place that knows which files belong to whom. It now offers a peer-only read.
- The store owns its fold cache. It now keys that cache by counters rather than content.

No caller changes.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

**Own records.** IntentStore already skipped every own-origin replica row, so dropping the own stream from its read changes nothing it used, provided the store's machine id equals the reader's own id. One case differs: an install with the journal on but no mesh identity gives the store `local` and the reader `m_host_<hostname>`. There the old code offered this machine's own journal rows as peer rows, so, for example, coverage rows pruned locally after COVERAGE_RETENTION_DAYS came back from the journal. They no longer do, which matches what the store intends. Its own records come from the local `ledger.jsonl` and `coverage.jsonl`. A machine whose local ledger is lost but whose journal still holds its own rows behaved the same before: those rows were skipped. That gap is pre-existing and unchanged.

**Peer freshness.**
- `fold(true)`: peers are seen by the next call, as before.
- `fold(false)`: before the change, it re-read peers but returned the cached fold (cache key `own:<appended>`) whenever nothing local was written, so peer changes were already invisible to it until a local write. Now it shows the peer set as of the last peer read. That is usually the same or fresher, with one exception: on the old code the first `fold(false)` after a local write re-read the peers live, and now it uses the last read, at most about 30 s old (the catch-up timer's fold(true)). A narrow consequence: IntentIntake.receipt, checking whether a channel row mirrors an app event a peer accepted in the last ~30 s, may write a duplicate receipt instead of an alias.
- `get()` and `all()` with no argument still refresh peers.

**Other users of loadAllOriginRecords** are untouched. The new method and its cache key are separate.

**Cached fold objects** are shared with callers, as before. This change does not add sharing.

## 6. External surfaces

None: no route, config or file format changes. The stats object gains `peerReads` and `folds`.

## 7. Multi-machine posture

- **Every machine:** the read cost drops.
- **Peer visibility:** unchanged for `fold(true)`; the same or better for `fold(false)`.
- **Journal:** no change to what is emitted or replicated.

## 8. Rollback cost

Revert the PR. There is no state, migration or format to undo.

## Second-pass review

**Reviewer:** Claude Opus 5.5 fresh-context reviewer subagent, Small Failures session, static read only (no tests run on the Studio).
**Pass 1 (8 Dec, about 08:50 PT): DO-NOT-CONCUR.** One MEDIUM: the peer digest keyed on the physical HLC only, so a same-millisecond peer rewrite could keep a stale fold. Seven LOW items: docstrings, the no-mesh-identity own-row case, get() re-reading peers, and tests that passed on the old code.
**Repairs:**
- The full HLC (physical, logical, node) is carried through the server seam into the digest.
- A same-millisecond test was added, and the random test now uses shared physical times.
- stats.folds is asserted as a number.
- get(key, false) is used in prevState.
- The docstrings and this document were corrected.
**Pass 2 (8 Dec, 09:32 PT): CONCUR.** No HIGH or MEDIUM. Four LOW items, all addressed before this record:
- the refresher is named as the catch-up timer (applyRevokes, about 30 s), not the review pass;
- fold(false) staleness after a local write is stated, with the IntentIntake receipt case;
- the no-mesh-identity own-row case is named in "Own records";
- the random test now asserts fold(false) against a fresh fold over the peer rows of the last read.
**Independent read of the artifact: concur**
