# The stuck input watcher reads screens without holding up the server: side effects

**Change class:** correction — corrects: observed: on 24 December 2026 the server of one machine stood still for 6 to 8 seconds in every five minutes for about 1,460 screen reads, by estimate some 570 of them from this watcher — surface: the server answers while many sessions are open

Tier 1. Files: src/core/StuckInputSentinel.ts, tests/unit/StuckInputSentinel.test.ts, upgrades/next/stuck-input-reads-without-waiting.md (release note).

- **Harm removed.** The blocking read of every Claude session every ten seconds. The number of all reads and their seconds is measured in the server's own log; this watcher's share is an estimate from 19 sessions and 30 rounds.
- **Smallest change.** The timer uses the non-blocking read that already exists and hands the screen to the same decision as before.
- **Left out on purpose.** A Codex session is read as before, because it is read only while a message waits at its prompt. The last look right before a key is pressed also stays as it is.

## Review

- **Over-block and under-block.** The decision is the same code with the same text. A read that fails gives "no screen", as the blocking one does.
- **Time between reading and acting.** Each session is judged right after its own read, not after the whole round. A key is pressed only when the same text stood there in at least two rounds, and the look for suggested text right before it is still made at that moment.
- **Two rounds at once.** Not possible: a new round waits until the last one is finished. Each read has its own time limit.
- **Stopping.** An answer that arrives after a stop is dropped.
- **A session that starts during a round.** Sessions that are gone are cleared at the beginning of the round, when the list is fresh. Clearing at the end could have removed the marker of a session that started in between.
- **Layer and authority.** See docs/signal-vs-authority.md. No new decision and no new authority.
- **Interactions.** Calls for the same screen with the same depth share one answer, as for the other watchers.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: a screen exists on one machine only.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the watchers that read screens on a timer and their release notes.
- **Found:** the connection watcher got the same non-blocking read on the same evening.
- **Differs:** this watcher presses keys, so it judges each session at once after its read.

## Constitution check

One run on the final text, 112 standards, one finding.

- **Judgment Within Floors (are the limits needed).** The round of ten seconds and the two rounds before a key is pressed are the watcher's existing values; this change neither sets nor moves them. Only the way the screen is read changes.

## Framework generality

Claude Code sessions and all others except Codex are read without blocking. A Codex session is read as before, only while a tracked message waits at its prompt.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
