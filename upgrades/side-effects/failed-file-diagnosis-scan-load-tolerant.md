# Side-Effects Review — failed-file diagnosis process-scan test without Node start-up

**Version / slug:** `failed-file-diagnosis-scan-load-tolerant`
**Date:** `2026-11-29`
**Author:** `echo (echo-increasing-throughput; flaky-file owner per Chief of Staff 2026-11-28 23:56)`
**Second-pass reviewer:** `independent fresh reviewer subagent (no author context)`

## Summary of the change

Tier 1, test-only: one test file. In "bounds real process scans", the fake `ps` placed first on PATH is a `/bin/sh` script that runs `exec /bin/cat <file>`, where the file holds the rows and is written before the scan. Before, it was a `#!node` script that printed the rows itself. The row counts, the production execFile options (timeout 2000 ms, maxBuffer 8 MiB) and all assertions are unchanged. This touches no decision point.

## Decision-point inventory

None. No runtime code changes, so this has no decision-point surface.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

---

## 2. Under-block

No block/allow surface — under-block not applicable. Both cases still go through the real `execFile` stream limits. The 500,000-row case still exceeds the 8 MiB buffer and must stay unknown. The 100,000-row case still has to be read within the real 2 s timeout, without the Node cold start that sat inside that budget.

---

## 3. Level-of-abstraction fit

Fixture-level: the fake's start-up cost was not the subject of the test. Making the timeout injectable in the service was not needed.

---

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point.

---

## 5. Interactions

The fake depends on `/bin/sh` and `/bin/cat`, which are present on macOS and Linux verifiers. The output file lives in the case's temporary root, which is already cleaned up.

---

## 6. External surfaces

None. Test-only.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable: test-only, with no runtime state.

---

## 8. Rollback cost

Revert the commit.

## Second-pass review

**Reviewer:** independent fresh reviewer subagent with no author context, on the exact worktree diff (2026-11-29 00:02 PT). Verdict: CONCUR. It checked the byte sizes (100,000 rows = 2.2 MB under 8 MiB; 500,000 rows = 11 MB over it), that the output is byte-identical, quoting safety for mkdtemp paths, that the real execFile limits are still exercised with every assertion unchanged, and the cleanup inside h.root. It noted that the 500,000-row case already could not tell a buffer overflow from a timeout; this change makes the buffer the one that trips in practice.
