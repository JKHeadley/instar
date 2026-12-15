# Side-Effects Review — two tests stop sharing fixed home paths with a second run

**Version / slug:** `two-run-test-collisions`
**Date:** `2026-12-14`
**Author:** `echo (Version Compatibility)`
**Second-pass reviewer:** `Scaling the Test Line (non-author static read)`
**Change class:** no-behaviour-change — test-only: two test files change; no source file changes

## Summary of the change

A static audit of what two verify runs on one machine would share found three tests that use fixed names outside the run's private temp folders. A third, the fixed port 5677 in `tests/e2e/test-agent-leak-guard-lifecycle.test.ts`, is already handled by Throughput's change in group 62, so this change leaves that file alone. This change fixes the other two:

- `tests/unit/drop-pickup.test.ts` wrote `~/.instar/messages/drop/target-agent` and `~/.instar/agent-tokens/target-agent.token` in the real home. It now uses `useHermeticHome()`, the existing per-file private HOME.
- `tests/integration/threadline/single-store-cmt497.test.ts` wrote and removed `~/.claude/projects/cmt497-test-project` in the real home. It now uses `useHermeticHome()`.

Both also wrote to the operator's real home on every run. The private HOME ends that too.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

The audit lists the low-risk shared names it leaves as they are, with reasons: the pi real-binary ports, which those tests only use when explicitly enabled, and a failure-only log append.

## 3. Level-of-abstraction fit

Per-file fixes using the existing helper. The verifier keeps the real HOME, because many tests rely on it.

## 4. Signal vs authority compliance

Not applicable.

## 4b. Judgment-point check

None.

## 5. Interactions

`useHermeticHome()` swaps HOME for the whole file, before its own hooks. Neither file reads anything real from the home.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Not applicable.

## 6c. Delight the user

Not applicable.

## 7. Multi-machine posture

Not applicable.

## 8. Rollback cost

A revert.

## Seen before

- **Searched:** `tests/setup/hermetic-home.ts` and the files that use it; `tests/vitest-setup.ts`, which already isolates CODEX_HOME and the host spawn-holders file; group 62's members, for the port-5677 file.
- **Found:** the private-HOME helper exists and is required for Threadline bootstrap tests. Throughput's group 62 change already handles the leak-guard e2e's fixed port.
- **Differs:** this applies the helper to the two files the audit found writing fixed paths in the real home.

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), CONCUR by static inspection on the two private-HOME changes: both resolve their paths inside the file-scoped home, with cleanup after. Echo Identity and Security Levels (non-author) also concurs on the two fixed home paths: DropPickup and AgentTokenManager resolve their paths at use time, and the verifier's environment excludes the registry override. Neither review gives clearance for two runs.
