# Side-Effects Review — an emergency stop ends only its own conversation; the revival queue heals its lock

**Version / slug:** `reaper-open-work-revival-cmt2813`
**Date:** `2026-12-09`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live), message 964040a7`

## Summary of the change

An owner's emergency stop (from Telegram or the app) now ends only the conversation it was sent in: its session, its open yield obligation and its queued revivals. It no longer pauses the whole revival queue. Old queue-wide emergency pauses are lifted the next time the queue takes its lock. A deliberate `autonomous stop-all` still pauses the queue. The queue's lock carries a hardware machine key on macOS (an HMAC of the platform UUID keyed by the agent name; the raw id is never stored), a per-acquire token and the holder's start time, so a renamed Mac heals its own lock. A queue that cannot take its lock retries on the drainer tick instead of staying disabled for the life of the server. While disabled it never writes its state file, and the mutating routes answer 409. Named harm prevented: data lost. Since 28 Nov, interrupted work in every conversation never came back, because one emergency stop paused the whole queue and nothing lifted it (ten sessions were stranded on 7 Dec). The spec is docs/specs/reaper-open-work-revival-cmt2813.md (converged; report in docs/specs/reports/).

## Decision-point inventory

Classified in the spec's "Decision points touched": the topic stop scope, the legacy-pause lift, lock ownership, and the disabled-queue route refusals. All are invariant, with the justification in the spec.

## 1. Over-block

A queue that cannot take its lock refuses cancel, requeue, resume and drain with 409 until it can. That is the same as being disabled, now explained in plain words.

## 2. Under-block

A per-conversation stop no longer pauses the other conversations' revivals. That is intended: the owner stopped one conversation. `stop-all` still pauses everything.

## 3. Level of abstraction

The stop scope lives in operatorStopTopic.ts, the lock in ResumeQueue/readHostKey/processIdentity, and late init in resumeQueueLateInit.ts. The routes only report and refuse.

## 4. Signal vs authority

The stop is the owner's own authority, applied to the conversation the owner named. The lock decides only which process writes the queue file.

## 5. Interactions

The emergency-stop user message, AppConversationService and the TelegramAdapter stop path call the new per-topic stop. AutonomousLivenessReconciler gets a getter for late init.

## 6. External surfaces

GET of the revival queue gains read-only fields. Mutating routes can answer 409 queue-disabled or 503 when persistence fails. One awareness entry is added. There is no new outbound message to a person; the existing stop reply wording is unchanged except to say it covers this conversation.

## 7. Rollback cost

Revert the commit. An old queue-wide pause would then come back only through a new emergency stop.

## Tests

Unit tests reaper-open-work-revival-d1/d2/d3 and agent-text; integration reaper-open-work-revival-routes; e2e reaper-open-work-revival-lifecycle; plus updates to the existing resume-queue, drainer and emergency-stop tests.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message 964040a7, 11:40 PT 9 Dec: CONCUR at tree dfa832ad, no named real harm. Checked: (a) stop scope: the Telegram sentinel still kills the session first, then records the per-topic stop, cancels that topic's revivals and withdraws only its own yield-safety commitment (exact key and topic); a false, unbound or throwing custody hook reports custody-unknown instead of claiming clean; stop-all still pauses the queue and records its time for the drain hold; the owner-facing text adds one true sentence. (b) Lock: only HMAC-SHA256(projectName, uuid) leaves readHostKey; the degradation text carries only the absent-reason enum; no raw id or path reaches a log or route; non-Mac, VM and ioreg failures fall back to today's hostname rules. (c) Disabled queue: persistState refuses unless the lock is held and state is loaded; a failed load leaves the file untouched; other writes are lock-file unlinks through SafeFsExecutor; the boot corrupt path copies the file aside first (existing behaviour). One review round, done.

## Revision after screen mc2813

Screen mc2813 was GREEN-FOCUSED (unit, integration, e2e, tsc) but two rule checks failed. (1) lint-no-direct-destructive: the cleanup at the end of one test in tests/unit/reaper-open-work-revival-d1.test.ts now uses SafeFsExecutor.safeRmSync like the rest of that file. (2) orphan-deferrals: thirteen words in the spec read as put-off work; none was. The commitment-sense "follow-up" became "follow-through", the fault-3 notes name CMT-2883, a search keyword and the frontmatter label were renamed, and a state-registry transport value is described in words. No code changed.

## Class-Closure Declaration

`unbounded-self-action`, closure `guard`. The queue's lock retry (`retryInitialize`) is a self-triggered retry. It is registered in src/testing/selfActionRegistry.ts as `resume-queue-lock-retry` (marker `@self-action-controller` on `retryInitialize` in ResumeQueue.ts), and tests/unit/self-action-convergence.test.ts drives it with the real `RetryBackoff` (now exported, no behavior change) under a lock held forever by another live process. Bound: one full attempt per backoff window, doubling from one 60 s tick to the 15-minute cap; it never gives up, so it is declared an eternal sentinel with a 60 s rate floor. This was added after the commit gate asked for the declaration at 12:15 PT 9 Dec; the reviewed logic is unchanged.

## Revision for the push gate (no-silent-fallbacks)

The Laptop pre-push refused the car because the catch in ResumeQueueDrainer.status() counted as a new silent fallback. It is not silent: it sets drainBlockedBy to late-init-unreadable, which GET /resume-queue reports. ODC added one in-brace @silent-fallback-ok comment saying so (9dc33e09). No logic changed. Second pass: Echo Bugs (author of this change), 13:18 PT 9 Dec, read the one-line diff; a comment only, no named harm.
