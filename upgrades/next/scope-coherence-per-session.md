# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The scope-coherence checkpoint nudges a session to re-read its plan after about 20 edits without reading a design document. It now keeps a count for each session, instead of one count shared by every session on the machine. Each session has two small files in a folder for its machine, under `.instar/state/scope-coherence/`: the count, written by the collector hook, and the time of its last nudge, written by the checkpoint hook. One session's edits can no longer trigger another session's nudge, and one session reading its plan no longer clears everyone's count.

The session-start reset now sends the auth token, so the server accepts it. Before, the server refused every reset. It runs only on a real start or `/clear`, and it also works in worktree sessions. Codex sessions keep the checkpoint registered but it stays silent, because nothing counts a Codex session's edits yet. The trusted Codex hook slots are unchanged.

A server sweep runs every hour. It removes sessions idle for 48 hours and keeps at most about 1,000 sessions per machine. `GET /scope-coherence` shows the counts, adding `?scope=pool` for every machine and `?sessionId=` for a single session. On update, the old shared file is set aside, and it is removed after 7 days.

Thanks to brianjones, who found the shared count in outside pull request #133.

## What to Tell Your User

The "re-check your plan" reminder now judges each working session on its own edits. A busy session can no longer trigger the reminder in a quiet one, so the reminders should be rarer and better timed. Nothing for you to do.

## Summary of New Capabilities

- Per-session scope-coherence counts, kept in a separate folder for each machine.
- An authenticated session-start reset, on startup and `/clear` only, that also works in worktree sessions.
- `GET /scope-coherence?scope=pool` for every machine's sessions, and `?sessionId=` for one session.
- An hourly sweep with a cap of 1,000 sessions per machine.

## Evidence

- **Unit:**
  - `tests/unit/scope-coherence-per-session.test.ts`: the store, sweep, peer retirement, migration and rule parity.
  - `tests/unit/scope-coherence-hooks-per-session.test.ts`: the generated hooks, session isolation, the late-write guard, and that a Codex Stop stays silent.
  - `tests/unit/ScopeCoherenceTracker.test.ts`.
  - The existing hook and migration-parity suites.
- **Integration:**
  - `tests/integration/scope-coherence-routes.test.ts`.
  - `tests/integration/scope-coherence-pool.test.ts`.
  - `tests/integration/scope-coherence-old-reset-repro.test.ts`: confirms the old reset was refused, and runs the whole session-start hook, including in a worktree.
- **E2E:**
  - `tests/e2e/scope-coherence-per-session-lifecycle.test.ts`.
  - `tests/e2e/scope-coherence-lifecycle.test.ts`.
- **Spec:** `docs/specs/scope-coherence-per-session.md`, converged in 15 rounds.
