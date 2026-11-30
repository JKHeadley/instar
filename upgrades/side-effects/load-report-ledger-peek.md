# Side-Effects Review — machine-load report stops reading the test-runner ledger

**Version / slug:** `load-report-ledger-peek`
**Date:** `2026-11-29`
**Author:** `echo`
**Second-pass reviewer:** `independent read-only reviewer on the exact tree (Studio-slot rule), before the test slot`

## Summary of the change

Every 15 s the machine-load report asks whether the test-runner suite lane is full. It asked through `HostTestRunnerSemaphore.status()`. That also reads the event ledger with `readLedgerTail(paths, 50)`, which read the whole ledger file synchronously just to keep the last 50 lines. The live ledger grows to 5 MB before it rotates; on Justin's Laptop it was 4.8 MB on 2026-11-29. A Laptop CPU profile from 27 Nov put 46% of a 37 s event-loop stall in `readLedgerTail` under `machineLoadReport.doSample`. The comment above the wiring already said `status()` must not run on this timer.

Two changes:
- **`suiteSaturated()`:** a new method that returns exactly `status().suite.saturated` through the same `resolveContext()` and `readHolders()` reads (the tuning file, the holders file with its proof and witness files, and the turn check's idempotent directory create), never the event ledger, the admitted list or the turn history. The load report uses it. The live-holder count is moved into one private helper that `status()` and `suiteSaturated()` share, so the two can't disagree.
- **`readLedgerTail`:** it now reads each file backwards from its end in 64 KiB steps, only as far as the wanted lines need. Lines are split on the newline byte before decoding, so a multi-byte character on a chunk edge is never cut. Its result is unchanged; a test compares it against the old whole-file read for many file shapes. This helps `status()`'s other callers too (the status route and the tuning-baseline check).

Files: `src/core/hostTestRunnerSemaphore.ts`, `src/commands/server.ts` (one line and a comment), `tests/unit/host-test-runner-ledger-tail.test.ts` (new). Tier 1: small, reversible, no new decision.

## Decision-point inventory

No new decision point. `suiteSaturated()` returns the same boolean as before through a cheaper read; it feeds the same `testRunnerSaturated` field of the load report.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

## 2. Under-block

No block/allow surface. `status()` still reads the turn history and the admitted list for its other callers; those are small files.

## 3. Level-of-abstraction fit

Right layer: the semaphore owns its files, so it offers the cheap question itself, as the spawn semaphore already does with `peek()`.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface. `testRunnerSaturated` is one signal inside the load report.

## 4b. Judgment-point check

No new heuristic.

## 5. Interactions

- **Same answer:** the same filters (held rows, live pid, inside TTL) through one shared helper; a test checks free and full lanes against `status()`.
- **Ledger readers:** `readLedgerTail` keeps its contract: the newest rotated segment when the live file has no events, torn lines skipped, the newest `maxLines`. A test compares it with the old implementation on CRLF, blank lines, no final newline, a torn last line, an empty file, and a multi-byte character at every byte offset of the chunk edge.
- **Cost:** on a 5 MB ledger, a 50-line tail now reads at most 64 KiB (tested), against the whole file before.

## 6. External surfaces

None. The load report's field and the status route's output are unchanged.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — fewer event-loop stalls on busy test machines; nothing on screen moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: the test-runner files are per host, and each machine's load report reads its own.

## 8. Rollback cost

Revert and ship the next patch. No state, file format or config change.

## Class-Closure Declaration (display-only mirror)

- **`defectClass`**: `unbounded-self-action`.
- **`closure`**: `n/a`.
- **Reason:** no self-triggered action is added or changed. A read gets cheaper; the 15 s timer and what it does with the answer are unchanged.

---

## Second-pass review

Independent read-only reviewer (Claude Sonnet 5.5) on 16aed3db3: CONCERN, code correct. It checked: suiteSaturated() equals status().suite.saturated in every case; readTailLines matches the old read on an empty file, no final newline, CRLF, blank and lone-CR lines, BOM, a line over 64 KiB and maxLines above the line count; no off-by-one; the 15 s timer is the only caller that needed switching. Dispositions:
1. The boundary test never put a multi-byte character on the chunk edge. FIXED: the new test places a 3-byte character across the 64 KiB edge at each of its byte offsets and asserts the edge really falls inside it.
2. maxLines 0 returned nothing where the old read returned every line. FIXED, and tested.
3. The readSync return value was ignored. FIXED: only the bytes read are used.
4. Three other status() callers use only liveHolders (machine census, Local Verify polls). ACCEPTED: they now pay only the bounded tail read.
5. The doc understated what readHolders reads. FIXED above.
