# A session is asked for its login only when a login is missing: side effects

**Change class:** correction — corrects: observed: on 24 December 2026, 19:10 to 19:15 PT, the server of one machine asked tmux 322 times in five minutes for the login folder of a session, 1.5 seconds of standing still, while no login was missing — surface: the server answers while many sessions are open

Tier 1. Files: src/monitoring/MissingLoginSessionDetector.ts, src/commands/server.ts, tests/unit/MissingLoginSessionDetector.test.ts, tests/unit/proactive-swap-production-wiring.test.ts, upgrades/next/login-asked-only-when-missing.md (release note).

- **Harm removed.** About 240 blocking program starts in five minutes from the detector, estimated from 24 sessions and its round of thirty seconds, and those of the account-swap watcher every three minutes.
- **Smallest change.** Both look at the list of accounts first, which is in memory.
- **Left out on purpose.** No remembered folders: a session can move to another account at any time. The other readers of this folder stay as they are.

## Review

- **Over-block and under-block.** With a missing login both do exactly what they did before. Without one the result was always "nothing found", and it still is.
- **A login that is lost between two rounds.** It is seen in the next round, as before.
- **The record of the detector.** When the sessions were not asked, their number is now empty instead of a count, so that nobody reads it as "no sessions".
- **Layer and authority.** See docs/signal-vs-authority.md. The detector still only reports.
- **Interactions.** The swap watcher gets the same list of sessions with the same fields.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: the login folder and the tmux session exist on one machine only.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the readers of a session's login folder and their release notes.
- **Found:** the detector was written to ask the real folder because the recorded account can be wrong.
- **Differs:** that stays. Only the time of asking changes.

## Constitution check

One run on the final text, 112 standards, one finding.

- **Bug-Fix Evidence Bar (no reading after the change).** Measured from the server's own log: 322 questions in five minutes, 1.5 seconds. Estimated: the share of 240, from 24 sessions and ten rounds. The new case counts the questions and gets zero while no login is missing; it fails without the change. The reading on the running server is possible only after an install; the same log line, SessionManager.js configHomeForSession in logs/sync-calls.jsonl, is then read again by the author.

## Framework generality

The detector asks the sessions of every framework as before, and the account-swap watcher asks only sessions of claude-code as before. Only the moment of asking changed.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
