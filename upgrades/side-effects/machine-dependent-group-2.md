# Side-Effects Review — Self-knowledge tree test runs on every machine

**Version / slug:** `machine-dependent-group-2`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: the real-agent tree test ran only on the one machine holding three absolute agent folders and was skipped everywhere else — surface: tests/unit/RealAgentTrees.test.ts builds its three agents in a temporary folder`

Tier 1, test-only change. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

tests/unit/RealAgentTrees.test.ts replaces three absolute agent paths under one person's home with three fixture agents written to a temporary folder at collection time, in the production layout (.instar/AGENT.md, .instar/config.json with a messaging list, .instar/MEMORY.md, and .instar/soul.md for one agent). The skip-if-missing guards are removed because the fixtures always exist. The folder is removed after the file with SafeFsExecutor. All assertions are unchanged.

## Decision-point inventory

- No product decision point is touched. The test's own platform filter (enabled false is dropped) is kept and is now exercised by a disabled entry in one fixture.

## 1. Over-block

None. The test may now fail on machines where it was skipped; any such failure is a real TreeGenerator or SelfKnowledgeTree defect, because the fixtures are fixed content.

## 2. Under-block

The test no longer sees the content of real agent folders. That content was only present on one machine and changed day to day, so it was not a reliable check. tests/unit/TreeGenerator.test.ts still covers richer AGENT.md shapes.

## 3. Level-of-abstraction fit

The test brings what it needs, as the other TreeGenerator tests already do.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — test-only; no signal or authority changes.

## 5. Interactions

The fixture folder is created under the run's temporary folder, never inside the checkout, so the source-tree guard is not involved. Nothing is saved into an agent folder; generate() only reads.

## 6. External surfaces

None.

## 7. Multi-machine posture

The point of the change: the same six cases run identically on every verification machine.

## 8. Rollback cost

Revert the one test file and the two notes. No state.

## Conclusion

Smallest change that turns a one-machine test into one that runs everywhere without weakening any assertion.

## Screen

Screen by Turns on this exact code tree: tests/unit/RealAgentTrees.test.ts, lint and tsc.

## Second-pass review

**Reviewer:** stewardship (stewardship, a peer session, not the author's subagent). CONCUR, message 1201d34d-3c12-49d6-b72e-7f4751e2025d, harm-only, one round: "The delta writes the fixture AGENT.md into projectDir, which matches TreeGenerator.readAgentMd(), fixing the gap I found. Both copies, config and memory are created beneath the unique mkdtemp root, and afterAll removes only that root through SafeFsExecutor. I found no path to a real home or agent folder."
