# Side-Effects Review — a GitHub settings read that failed on transport alone is read once more

**Version / slug:** `floor-settings-reread`
**Date:** `2026-12-18`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Scaling the Test Line (non-author)`

**Change class:** correction — corrects: observed: on 18 Dec the merge floor held every admission and landing 28 times, 52 min 12 s in all, because GitHub settings reads failed on the network — surface: Local Verify floor gate: a settings read that failed on transport alone is read once more inside the same 30 s budget, so a brief network delay no longer holds admissions and landings

## Summary of the change

The local merge floor reads three GitHub settings on every pass (the main branch rules, the main branch, and the main-protection ruleset's bypass setting), each with 30 s. When any read fails, the settings are unreadable and every admission and landing is held until a later pass reads them. On 18 Dec there were 28 such holds, 52 min 12 s in all, median 91 s. The 55 failed calls behind them were 53 network timeouts and two unexpected EOFs, with no quota answers. Shared outside network latency was seen around 27 of the 28 holds; no single cause is proven.

`src/localVerify/floorGate.ts`: a read that failed on transport alone, with no HTTP answer, is read once more:
- after a jittered pause of 200-1000 ms, and only inside what is left of the original 30 s budget;
- skipped, and audited, when less than 2 s would be left;
- an answer that arrives after the budget is not taken;
- reads that succeeded are kept; settings are never reused from an earlier pass.

HTTP errors, malformed data, a credential helper's timeout and every other failure are never read again; they hold exactly as before, with the reason. From the first failed read until the new evaluation is published, `settingsReadable()` is false and the floor state is `settings-unreadable`, so nothing is admitted or landed on the last settings meanwhile. An unexpected failure during the pass publishes unreadable settings.

`src/localVerify/reconcilerSeams.ts` marks a failure as transient only when there is no HTTP status and the call timed out or its error names a transport timeout or a cut connection (`FLOOR_READ_TRANSIENT`), and passes the shorter time limit to the GitHub CLI. `src/monitoring/githubReadJournal.ts` forwards that time limit through the journal wrapper.

## Decision-point inventory

One: whether a failed settings read is read again. Only a transport failure with no HTTP answer is, once, inside the same budget.

## 1. Over-block

One deliberate addition: the hold now starts at the first failed read instead of when the pass finishes, up to the same 30 s earlier, so nothing is admitted on settings a failing pass cannot vouch for. A pass that would have held still holds, with the same reason.

## 2. Under-block

Settings are evaluated only from reads made in this pass; nothing older is reused, and an answer after the budget is discarded. Nothing is admitted or landed between the first failed read and the published evaluation.

## 3. Level-of-abstraction fit

The retry sits where the three reads are made and judged, and the transient mark is set where the CLI's exit is known.

## 4. Signal vs authority compliance

No authority added: the floor's admit and land decisions are unchanged; this only lets a read that failed on transport be read again before the decision.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

At most one extra settings call per failed read per pass, inside the same 30 s budget, so a pass stays within the same 30 s budget as before. New audit events: `floor-settings-reread` (the reads re-read, pause, budget left, which recovered, any remaining errors) and `floor-settings-reread-skipped`.

## 6. External surfaces

None beyond the audit events above. No route, config key or migration.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local: each machine's floor reads GitHub for itself.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Migration parity

None needed: server code only, picked up on update.

## Unverified, stated plainly

A real transport timeout has not yet been re-read in production; the first network delay after this ships is its first live use. Unit tests cover the re-read, the skip, a late answer, the hold while a re-read is pending, and the transient classification.

## Seen before

- **Searched:** the local-verify floor settings records.
- **Found:** 2026-12-11 (floor-settings-say-why), a settings-unreadable hold now records which read failed and why.
- **Differs:** that change named the failure; this reads a transport failure once more, so a brief network delay no longer holds.

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. Holds on fr1 (three faults) and fr1b (one test clock) were fixed in fr1c, which Scaling concurred (c7e94b43). Ladder Operations concurred on the screen inputs and readiness (7767121b).
