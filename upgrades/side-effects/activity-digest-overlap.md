# Side-Effects Review — Session summariser stops paying twice for the same work

## Summary of the change

Tier 1: a narrow, reversible bug fix in the session-activity summariser (CMT-2677). Size: 5 runtime/registry files changed plus one new test file, roughly 250 added and 70 removed lines. Effort: no spec rounds (Tier 1), one design pass, one partitioner redesign after a test showed a lone message being dropped, and one revision after the independent review found three ways activity could be lost (all fixed, see the review file).

Evidence from the Studio (the lead machine), 2026-12-03: `/metrics/features` shows 12,638 SessionActivitySentinel calls and 197.7M input tokens in 24 hours (p50 10.3 s per call). The server log shows one periodic scan running 17:12:50 → 17:44:00 and writing 181 digests across 28 sessions, longer than its 30-minute `setInterval`. In the digest files, 168 of the last day's digests had `startedAt == endedAt` (all `session_end`), 165 shared a start with another digest of the same session, and a single session (0f0bb139) received 120 digests in one scan reaching back to 25 November. `sentinel-state.json` showed sessions whose saved `lastDigestedAt` was hours older than their newest digest, which is the signature of lost writes.

Causes and fixes:

1. **Overlapping scans.** `setInterval` fired a new `scan()` while the previous one was still running. Both read the same state, digested the same windows, and the slower one saved its stale snapshot last. Fix: `scan()` is single-flight; a call during a running scan returns the running scan's promise (the `/episodes/scan` route shares it too).
2. **The activity check could never be true.** It compared `lastActivityAt` with `lastDigestedAt`, which were always written with the same value. Fix: `digestDue()` — first digest always; afterwards only when the pane fingerprint (`hashPaneOutput`, digit runs masked so a ticking timer is not "new") differs from the last digested one or a linked Telegram message arrived after the last digested window.
3. **Lost and backwards progress.** State was saved once at the end of a scan. Fix: each session's progress is written (re-read, change, write) as soon as it is made and never moves `lastDigestedAt` backwards.
4. **Zero-length windows.** The pane snapshot (no timestamps) was a timeline event stamped at `lastDigestedAt` or now, and after a time-threshold flush it sat alone in a `start == end` window. Fix: the snapshot is not a timeline event; it joins the newest message window and stretches it to the capture time, or gets its own window from the last digest (or the session start) to the capture time.
5. **Repeat windows still paid.** `saveDigest` de-duplicated on (session, start, end) only after the model call. Fix: `findDigestForWindow` is checked before the call.
6. **Older topic history.** A session's first digest pulled the topic's last 200 messages with no lower bound. Fix: before the first digest, messages older than 15 minutes before the session's start are excluded (they belong to an earlier session on that topic). The 15-minute lead-in keeps the message that caused the session to be spawned.
7. **Failed windows: bounded retry, never silently lost.** A window whose model call throws or whose reply does not parse stops the pass; progress is saved only through the last good window and the pane fingerprint is not recorded, so the next scan retries it. After `MAX_FAILED_SCANS` (3) consecutive failed scans the failed window goes to the pending queue (as before for errors) and progress moves past it, so one bad window cannot charge every scan forever.
8. **Message cursor.** Progress through messages is kept separately as `lastMessageAt`, the newest message stamped strictly before the end of the last digested window (a message on a window's end boundary opens the next window, so a failed next window re-reads it), rather than the capture time. A message stamped before a capture but written to the log after it (long-poll delay, inbound queue, replay after an outage) is therefore still picked up. On a session's first digest the cursor is never set below its own window start (session start minus the 15-minute lead-in), and a first digest that held no message starts it there, not at the capture time, so its first message is read even when it was logged after that capture with an earlier stamp. Rows written before this change (a `lastDigestedAt` without a `lastMessageAt`) keep reading from `lastDigestedAt`, so an upgrade does not re-read old messages of live sessions. A session whose start time cannot be parsed has no window start; its first-digest cursor falls back to the capture time as before.

Files: `src/monitoring/SessionActivitySentinel.ts`, `src/memory/ActivityPartitioner.ts` (`messagesAfter`, `windowStart`, `now` inputs), `src/memory/EpisodicMemory.ts` (optional `lastOutputHash`, `lastMessageAt`, `failedScans` state fields, public `findDigestForWindow`), `src/testing/selfActionRegistry.ts` (new `activity-digest-scan` controller), `tests/unit/activity-partitioner.test.ts` (two tests corrected: one used invalid times such as 10:90, one now states the capture time), `tests/unit/session-activity-sentinel-cost.test.ts` (new).

## Decision-point inventory

- `digestDue()` — decides whether a background summary is worth a model call. It gates only the helper's own spend; it does not gate any message, session or user action.
- Single-flight `scan()` — decides whether a new scan starts or joins the running one.
- `findDigestForWindow` pre-check — skips a model call for a window already stored.

## 1. Over-block

The only thing "blocked" is a background summary. Cases where a summary is now skipped that arguably should run: (a) the pane is byte-identical apart from digits and no message arrived, yet work happened off-screen (for example a long command still running whose output has not changed). The next visible change or message triggers the digest, and the end-of-session synthesis still digests whatever remains, so the work is summarised later rather than lost. (b) A change that only alters numbers on screen (a test count going from 35 to 36) is masked; the surrounding output almost always changes too. (c) Messages from more than 15 minutes before a session's start are no longer part of its first digest. If no session was serving that topic at the time, those older messages are not summarised by this helper; they remain in the conversation history and in Telegram search.

## 2. Under-block

A busy session whose pane changes every scan is still digested every scan: that is real new work, and the cap on that is the existing scan cadence. Each digest still sends the whole 100-line pane rather than only the new lines; reducing per-call input further is the job of the planned Jev skip-gate replay (step 2 of CMT-2677) <!-- tracked: CMT-2677 -->. The pending-queue retry path still discards its result after a successful retry (pre-existing; it only removes the pending item). The Studio has 0 pending items, so it costs nothing today; filed as feedback <!-- tracked: fb-98ac748f-2ff -->.

## 3. Level-of-abstraction fit

The fixes sit where each cause lives: concurrency in the sentinel that owns the timer callback, window shape in the partitioner, the pre-call duplicate check beside the existing post-call one in EpisodicMemory. No new parallel gate; the server wiring in `src/commands/server.ts` is unchanged.

## 4. Signal vs authority compliance

Reference: `docs/signal-vs-authority.md`. No blocking authority over agent behaviour or information flow is added. `digestDue` is a cost decision for the helper's own background work, using structural facts (a hash and message timestamps), not a brittle judgement over content.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. "Did the screen or the conversation change since the last summary?" is an enumerable structural fact. Whether a changed window is worth summarising is exactly the judgement step 2 will hand to Jev, measured against a replay first.

## 5. Interactions

- End-of-session synthesis (`sessionComplete`) and the periodic scan now share a per-session lock, so they cannot digest the same window side by side. Synthesis still runs after its final digest attempt.
- `/episodes/scan` shares the running scan instead of starting a second one; its report is the shared scan's report.
- WorkingMemoryAssembler and the episode routes read digests only; window shapes change for new digests (no zero-length windows, last window ends at capture time). Old digests are untouched.
- SemanticMemory entity extraction happens per digest as before; fewer duplicate digests also means fewer duplicate entity lookups.
- The `/metrics/features` attribution is unchanged, so the effect is visible on the same row.

## 6. External surfaces

No route, schema or message changes. `sentinel-state.json` gains an optional `lastOutputHash` per session; older readers ignore it, and an entry without it is treated as "pane changed" once, after which it is filled in. Model spend drops; summaries keep the same format.

## 6b. Operator-surface quality

No operator-facing surface changes. The release note explains the change in plain words.

## 6c. Delight the user

The person sees nothing different except a lower model bill and fewer rate-limit collisions with real work.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design, unchanged: only the awake machine scans (the existing `coordinator.isAwake` check in `server.ts`), and episodic state lives in that machine's state directory. When the lead moves, the new lead's state for a session may be older or missing; at worst it re-digests once, after which the fingerprint skip applies. That is the same posture as before the change, minus the repeated re-digesting.

## 8. Rollback cost

Revert the commit. No migration: the extra state field is ignored by the old code, and digests written by the new code are ordinary digests. Old behaviour (and its cost) returns.

## Conclusion

Ship. The change removes a positive-feedback loop (long scans → overlap → lost progress → more re-digesting → longer scans) and three sources of repeat model calls, without changing what a summary is or adding any authority over agent behaviour.

## Second-pass review (if required)

Required (the component is a sentinel). See `upgrades/reviews/activity-digest-overlap-independent.md`. Round 1 raised three ways activity could be lost (junk replies marked done, a capture-time message cursor, the trigger message excluded); all fixed. Round 2: concur, with one end-of-session concern (a failed final window was neither queued nor retried), fixed with a `final` flag and a test. Reviewer concurred.

## Evidence pointers

- Studio metrics and log lines quoted above (read 2026-12-03 18:47–18:52 UTC through the Studio's files API and `/metrics/features`).
- `tests/unit/session-activity-sentinel-cost.test.ts` — 13 regression tests (single flight, unchanged pane, ticking timer, new message wakes, monotonic progress, junk reply retried a bounded number of scans then queued, junk reply leaves the pane un-fingerprinted, late-logged message still digested, the message that started a session is included, repeat window not sent, no zero-length window, window from last digest, older history excluded). The repeat-window pre-check matters most when an identical window recurs (a retry after a failed pass, or the stored window of a pass that was cut short); in steady state each pass ends at a new capture time.
- Existing suites: `activity-partitioner`, `session-activity-sentinel`, `SessionActivitySentinel-entity-extraction`, `episodic-memory` (84 tests) and `self-action-convergence` (with the new controller) pass.

## Class-Closure Declaration (display-only mirror)

- `defectClass`: `unbounded-self-action`
- `closure`: `guard`
- `guardEvidence`: `{ enforcementType: ratchet, citation: tests/unit/self-action-convergence.test.ts (controller activity-digest-scan in src/testing/selfActionRegistry.ts), howCaught: the controller drives the real digestDue + hashPaneOutput rule for 96 thirty-minute scans against a session that stays idle with a ticking timer; a rule without the digit masking, or one that digests whenever the pane is non-empty, emits on every scan and exceeds boundK 1. It pins the skip rule only: the single-flight scan and the per-session state writes are pinned by tests/unit/session-activity-sentinel-cost.test.ts. (The old code's failure was state loss under overlapping scans, which this controller does not model.) Control-loop edge: periodic scan → model call per session; steady-state bound: one digest per real change; settling brake: single-flight scan plus the saved pane fingerprint. }`
