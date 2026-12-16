# Side-Effects Review — e2e setup and teardown hooks get a bounded 60 s limit instead of vitest's 10 s default

**Version / slug:** `e2e-setup-hook-limit`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Increasing Throughput (non-author)`

**Change class:** correction — corrects: observed: on 16 Dec 2026 two merge checks stopped on a 10 s setup-hook kill in unrelated end-to-end files (#4734: tests/e2e/codex-session-lifecycle-reliability.test.ts at 01:00; #4735: tests/e2e/feedback-triage-lifecycle.test.ts at 01:42), because vitest.e2e.config.ts sets testTimeout 120 s but no hookTimeout, so every e2e beforeAll and afterAll ran under vitest's 10 s default; feedback-triage's beforeAll also waits to its own 30 s deadline, which the 10 s kill made unreachable — surface: vitest.e2e.config.ts test.hookTimeout

## Summary of the change

`vitest.e2e.config.ts` now sets `hookTimeout: 60_000`. Nothing else in the lane changes: testTimeout stays 120 s, files stay sequential, lane deadlines are untouched. A hook that passes its own shorter timeout keeps it.

Both failing files normally take 2.7 s and 3.2 s in total; five idle Mini runs of the Codex file took 3.53 to 3.66 s each. Their setup starts a full AgentServer (the Codex file also spawns a real tmux session), and on a loaded host that setup passed 10 s. 207 of 792 e2e files start a server or spawn a session; one file set its own hook limit.

## Decision-point inventory

- vitest hook timeout for the e2e lane: 10 s default -> 60 s. No product code changes.

## 1. Over-block

None. The change only allows setup more time before failing.

## 2. Under-block

A genuinely stuck hook now fails at 60 s instead of 10 s; it still fails, with the same "Hook timed out" message. Throughput noted the worst case: each stuck hook can cost up to 60 s, so a file with a stuck beforeAll and afterAll costs 120 s, and per-test hooks can add more; the 60 min lane deadline is unchanged and still bounds the lane.

## 3. Level-of-abstraction fit

The lane config is where the 10 s default applied to all 792 files; fixing it per file would leave the class open.

## 4. Signal vs authority compliance

No authority change. Test timing only.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

Tests that set their own shorter hook limit keep it (vitest uses the per-hook argument over the config). No e2e test depends on the old default (reviewer checked; the self-deferral test's 5 s is its own timer). The in-suite guard is two cases in tests/unit/test-lanes-config.test.ts: the limit is 60 s and below testTimeout, and it is at least twice feedback-triage's 30 s inner deadline (regression for the inversion).

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Same config on every machine that runs the e2e lane.

## 8. Rollback cost

Revert the commit. No state or config change on any agent.

## Migration parity

Test configuration only; nothing installed on agents.

## Proofs

tests/fixtures/e2e-hook-timeout/ holds a fixture config that reads hookTimeout and testTimeout from the text of the real lane config (it does not import it, so the lane's test-runner bound logic is not evaluated twice) and three fixtures no lane includes: a stuck beforeAll that must fail at 60000 ms, a stuck beforeAll with its own 2000 ms that must fail at 2000 ms, and a 30 s own-deadline wait that must fail with its own message first. The one-time Mini run of these, plus both triggering files, is recorded with the group.

## Unverified, stated plainly

Which step inside each setup was slow is not known; both runs were on a loaded Studio. The fix bounds the setup; it does not explain the slowness.

## Seen before

- **Searched:** git history of vitest.e2e.config.ts and the two failing files, the verify run-detail log (live and rotated) for 'Hook timed out', and every vitest config and shared setup for a hookTimeout.
- **Found:** (searched 2026-12-16) no hookTimeout in any lane config or shared setup; only one e2e file set its own; the two failures on 16 Dec are the only 'Hook timed out' file failures in the logs read; #4002 and #4088 (27-28 Nov) moved feedback-triage's waits to an explicit 30 s deadline inside the hook without raising the hook limit.
- **Differs:** a lane-wide bounded hook limit, instead of per-file waits that the default hook limit could cut short.

## Conclusion

Loaded-host setup no longer fails e2e files at 10 s, and each file's own inner deadline can report what it last saw; a stuck setup still fails, at 60 s.

## Second-pass review

**Reviewer:** Increasing Throughput (non-author), 16 Dec 2026: CONCUR, static read of patch 906eec5eb8b68748c43ac120d1742fd7c2657048990e1dd4c21e57fb94bcdb38 (vitest.e2e.config.ts:27). Found no e2e dependency on the old default; the self-deferral timeout is its own 5 s timer. 60 s lets feedback triage reach its 30 s diagnostic while keeping an independent bound and explicit shorter limits. Noted that two hung hooks can cost 120 s and multiple per-test hooks more, so that is not a file-wide maximum; the lane limit is unchanged. Asked that the three expected-failure proofs be kept.
