# Restart of a Codex session that never started: side effects

**Change class:** correction — corrects: observed: three automatic restarts of a stuck Codex session were refused as busy on 2026-12-22 — surface: a Codex conversation that never began is restarted and takes messages again

Tier 1. Runtime files: src/core/SessionRefresh.ts, src/core/SwapWorkGate.ts (one type line), src/core/codexNeverStartedPolicy.ts. Tests: tests/unit/session-refresh-work-gate.test.ts, tests/unit/codex-never-started-policy.test.ts. Specification: docs/specs/swap-continuity-antithrash.md and its plain companion.

- **Harm removed.** The rule acts only on a session without a conversation id. Without an id the helper-task leg reads "absent", and "absent" counts as busy, so the rule could never succeed while the check is on. One session took no message for 29 hours and two messages to it were refused.
- **Smallest change.** One server-only caller class and one condition.
- **Which setting removes it.** Only switching the whole check for running work off, which would unprotect every working session.
- **Left out on purpose.** The class "recovery", which skips the check and could stop a working session whose hook is broken; ordinary restarts, which stay refused in this state; the limits of the rule (once in six hours, three times at most); why the first message was typed and not sent.
- **Over-block.** Less than before. A stuck session whose window reads as working stays refused.
- **Under-block.** A missing id is an observation, not proof: a broken hook can cause it too. Such a session can be restarted while its window is idle, at most three times. It accepts no message in that state either way.
- **Layer and authority.** The decision stays in the one check every restart passes. The class is set by the server only; no route reads it from a request. See docs/signal-vs-authority.md.
- **Interactions.** The restart limit and the in-progress guard apply as before. A refused attempt still counts toward the rule's three, as before.
- **External surfaces.** No route, setting or message changes.
- **Multi-machine posture.** Machine-local by design: each server restarts only sessions that run on its own machine.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of src/core/codexNeverStartedPolicy.ts and of the check for running work, and the records of both.
- **Found:** #4386 added the rule; #4942 records the id when a Codex conversation is restored.
- **Differs:** the tests of #4386 replaced the restart by a stand-in, so the refusal was never seen; #4942 does nothing for a session that is already stuck. These tests use the real check.
