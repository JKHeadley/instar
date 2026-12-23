# Side-Effects Review — Group: restart of a Codex session that never started

**Version / slug:** `group-codex-never-started-restart`

**Change class:** correction — corrects: observed: three automatic restarts of a stuck Codex session were refused as busy on 2026-12-22 — surface: a Codex conversation that never began is restarted and takes messages again

## Summary of the change

The rule that restarts a Codex session which never started was always refused as busy. It now has its own caller class in the check for running work, and an idle window is enough for it while a fresh lookup still finds the same session without a conversation id. Tier 1.

## Composition

The single member is upgrades/side-effects/codex-never-started-restart.md, with its plain record upgrades/side-effects/codex-never-started-restart.eli16.md and its release fragment upgrades/next/codex-never-started-restart.md.

## Decision-point inventory

- `consultWorkGate` for the class `codex-never-started` — modify — invariant: three plain facts, all required: the window reads idle, the helper-task leg is absent, and the same running Codex session has no conversation id.

## 1. Over-block

Less than before. A stuck session whose window reads as working stays refused.

## 2. Under-block

A missing id is an observation, not proof. A broken hook can cause it, and such a session can then be restarted while its window is idle, at most three times. It accepts no message in that state either way. The check therefore does not claim that the session never began, only that nothing is seen to run in it and that it has no id.

## 3. Level-of-abstraction fit

The decision stays in the one check that every restart passes. Simplest sound route: the specification makes the caller class the only thing that decides how a restart is judged, so a new class is the existing mechanism. The simpler choices fail: the class `recovery` skips the check and could stop a working session, and reading "absent" as idle for every caller would let ordinary restarts stop sessions whose helper tasks cannot be seen.

## 4. Signal and authority

No new authority. The class is set by the server only; no route reads it from a request. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The restart limit, the in-progress guard and the limits of the rule are unchanged. A refused attempt still counts toward the rule's three.

## 6. External surfaces

No route, setting or message changes.

## 7. Multi-machine posture

Machine-local by design: each server restarts only sessions that run on its own machine.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A rule that could never act can act now, and only on a session that is idle and still without an id. Not yet run on a live server.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, enforced by tests/unit/self-action-convergence.test.ts. The rule is registered there as `codex-never-started-restart`. The test refuses a session every 30 seconds for three days and counts at most three restarts. This change alters no limit; it lets the restarts that the rule already counted take place.

## Evidence pointers

tests/unit/session-refresh-work-gate.test.ts and tests/unit/codex-never-started-policy.test.ts.

## Seen before

- **Searched:** the history of src/core/codexNeverStartedPolicy.ts and of the check for running work, and the records of both.
- **Found:** #4386 added the rule; #4942 records the id when a Codex conversation is restored.
- **Differs:** the tests of #4386 replaced the restart by a stand-in, so the refusal was never seen; #4942 does nothing for a session that is already stuck. These tests use the real check.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

The first version used a plain flag. The reviewer held it: the specification makes the caller class the only authority, and a failed lookup also reads as "absent". The second version was held too: an id that arrives during the check could be read, and the ordinary idle exit would then have restarted a session that had just started. This version has one way through, and tests cover both cases and a replaced session.

Concur with this version. This was a review of the source only; the reviewer ran nothing.
