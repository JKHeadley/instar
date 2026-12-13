# Side-Effects Review — Local Verify semaphore capacity reads

**Version / slug:** `verify-semaphore-capacity-read`
**Date:** `2026-12-13`
**Author:** `echo (Claude Opus rebuild helper for Project Momentum; rebuild of PR #4021 on current main)`
**Second-pass reviewer:** `independent non-author reviewer subagent (see Conclusion)`
**Change class:** correction — corrects: observed: Local Verify capacity checks call the semaphore's full status(), which synchronously reads up to 50 lines of the event ledger and its newest rotated segment on the server thread, though they use only holders and caps — surface: Local Verify foreign-holder and suite-capacity reads

## Summary of the change

Rebuild of PR #4021 (frozen head 5d7dcb80) on main 62c15b6d. Main has since wrapped `status()` in a timed `statusUntimed()` and given the 15 s machine-load report its own `suiteSaturated()` read (#4563, 10 Dec), so the PR's server.ts hunk is already carried and is dropped. What remains:

- `HostTestRunnerSemaphore.status(opts)` / `statusUntimed(opts)`: optional `includeRecentEvents` (default true). False skips `readLedgerTail`; `recentEvents` and `skipHistogram` come back empty. Every other field is computed exactly as before.
- `orchestratorSeams.foreignSuiteHolders` and `serviceSeams.foreignSuiteHolders`: capacity-only read (they use only `liveHolders`).
- `serviceSeams.suiteCapacity`: reads `resolveContext().suiteCap.cap`, the same value `status().cap` returned, without the holders, turn or ledger reads.
- Unit test: a capacity-only read matches the full read on holders, caps and saturation and has no events or skip counts; the full read still counts the skip.

No server.ts change (TS2563 limit untouched).

## Decision-point inventory

- None changed. The seams feed the same watch-only bound and next-slot reservation with the same values.

## 1. Over-block

None: inputs to the decisions are unchanged.

## 2. Under-block

None. Default callers (diagnostic route, census) still get the ledger.

## 3. Level-of-abstraction fit

The option sits on the semaphore's own read; callers choose the cheaper read where they only need current state.

## 4. Signal vs authority compliance

- [x] No new authority; acquisition and release are untouched.

## 5. Interactions

The machine-maintenance census (`server.ts`) still calls full `status()`; left alone (not in the PR's scope, reads it rarely).

## 6. External surfaces

No route, config, state file or format change. Revert restores the earlier reads.

## Seen before

Searched: semaphore status reads event ledger on capacity check (seen-before.mjs: chat (partial, three machines did not answer), memory, rulings, handoffs, merged and open changes, failure log)
Found: 2026-11-27 handoff verify-semaphore-capacity-read and 2026-11-28 open PR #4021 (this change's original); 2026-12-10 #4563 added `suiteSaturated()` for the machine-load report
Differs: #4563 covered only the load report; the two Local Verify seams and the cap read still did the full read. This rebuild carries the rest of #4021 on current main.

## Conclusion

Second pass (independent reviewer subagent, did not write the change, read the diff and statusUntimed in full): `VERDICT: CONCUR`. Every field other than recentEvents/skipHistogram is computed without the ledger; `resolveContext().suiteCap.cap` is the value `status().cap` returned; both seams use only liveHolders; the test's ledger line yields `{test:1}` and does not affect later assertions. No real harm found. Tests written, not run (screen them in the gate).

**Side effects:** Capacity reads omit diagnostic events. Default status reads still return them.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 3244d590dd on 62c15b6d, tree 036e186c7c. The diagnostic tail is skipped only on explicit opt-out. Suite and targeted holder filtering and saturation do not use it. The cap comes from the same resolved context field. The server already uses suiteSaturated. The fixture writes a skip record accepted by readLedgerTail and contrasts normal and capacity-only results. It checks output parity, while the absence of the read itself was verified by source inspection. The builder reports tsc clean. The diff passed the whitespace check. Runtime checks pending. Keep separate from #3937 because both edit serviceSeams.ts.
