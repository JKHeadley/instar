# Side-Effects Review — The Work-Cards E2E Test Stops Its Runtimes and Closes Its Journals

**Version / slug:** test-agent-work-cards-teardown
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, one e2e test stops its work-board runtimes and closes their journals in teardown

## Summary of the change

tests/e2e/agent-work-cards-alive.test.ts:
- mkRig now also returns the CoherenceJournal it opens.
- The first rig's runtime is stopped and its journal closed exactly once (an idempotent closeRig): right after the first server stops and before the second boot builds its rig, or in an outer finally if the test fails earlier.
- The second rig's start sits inside a try whose finally stops its runtime and closes its journal, even if server2.stop() rejects.
- A new check: the second boot's journal writer is active (rig2.journal.status is 'active'). Before this change the first journal still held the lock at the second boot, so CoherenceJournal.tryActivate could leave the second writer locked out (Ladder Operations 4728a1c9).
- Every existing card and enabled-at assertion is unchanged.
- There is also a two-line comment.

Why: on main 7ebf6d92 (19 Dec 2026) the test failed, then passed on retry, with "ENOTEMPTY: directory not empty, rmdir .../agent-work-cards-alive-.../.instar/state" when afterAll removed the folder. The test started two WorkBoardRuntimes and opened two journals, and never stopped or closed them. A runtime's pickup timer can still write through its journal while the folder is being removed.

That this timer is the late writer is likely, not proven. Stopping what the test started is correct teardown either way. No assertion, timeout or src file changes.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

If another component writes late, the teardown can still race. This change removes the test's own unstopped writers only.

## 3. Level-of-abstraction fit

The test's own teardown.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

journal.close() does a final best-effort flush and releases its lock. The first journal now closes before the second boot, so the second boot runs with an active writer instead of a possibly locked-out one. That is a real change to the second boot's conditions, and the active-writer check makes it explicit. The card and enabled-at assertions then show whether that boot still writes nothing new.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** this test's history.
- **Found:** #3708 and 0580f093 changed its assertions and waits.
- **Differs:** first teardown fix.
