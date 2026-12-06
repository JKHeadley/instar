# Independent review: activity-digest-overlap (CMT-2677)

Reviewer: independent second pass (Echo sub-agent), 2026-12-03. Read the diff first, then the author's side-effects review.
Checks run: the two new/changed test files, session-activity-sentinel.test.ts, SessionActivitySentinel-entity-extraction.test.ts, self-action-convergence.test.ts (all green, 1053 tests); `tsc --noEmit` clean.

## Verdict: Concern raised

The single-flight scan, the per-session lock, and the re-read/modify/write state updates look correct. No deadlock: nothing nests the lock. The lock map cleans up after itself because of the `get === tail` delete. There is no `await` between the read and the save in `updateState`. `retryPending` no longer saves its stale state object. `recordProgress` cannot move `lastDigestedAt` backwards. The cost fix is sound. However, three paths now lose activity silently where the old code did not:

1. **A junk model reply loses the window permanently.** In `digestWindows` (SessionActivitySentinel.ts ~L344-360), `coveredUntil` advances before the model call. `digestUnit` returns `null` without throwing when `parseDigestResponse` fails (non-JSON reply, ~L432/L629). Only a *throw* reaches `savePending`. So on a null reply, progress and the pane hash advance (`recordProgress` in `digestIfChanged`), nothing goes to the pending queue, and the window is never summarised. The old code only advanced when `digests.length > 0`, so the next scan retried it. The side-effects review (item 7) says junk replies "still go to the existing pending queue". The code does not do that. The test "a failed model call advances progress" (cost test, ~L127) feeds `'not json at all'` and asserts one call. It passes, but it encodes this loss rather than guarding against it. The pending queue never holds that content.
   Even the throw path is effectively a loss: the author notes that a successful pending retry discards its result (pre-existing). Advancing past a failed window now makes that pre-existing gap the *only* path to recover it. Suggested fix: send a null parse to `savePending` too, and make the retry path save the digest. Or advance only over windows that succeeded or were already digested, with a per-window failure cap.

2. **Progress now jumps to wall-clock "now", which drops Telegram messages logged late.** `attachSnapshot` stretches the newest window to `now` (ActivityPartitioner.ts, `partition`; the sentinel never passes `now`, so the value is `new Date()` at partition time). `lastDigestedAt` therefore becomes the capture time. The next scan filters messages with `m.timestamp > lastDigestedAt`, and `hasNewTelegram` uses the same strict test. Inbound rows are stamped with Telegram's `msg.date` (TelegramAdapter.ts ~L7071/7454/7512, second precision) or `acceptedAt`. Neither is the time the row was appended to the log. Any message that is sent before a scan but appended after it falls behind the cursor forever: long-poll latency, the durable inbound queue or hold-for-stability, or a backlog replayed after a restart or outage. The old cursor was the last *message* timestamp, which did not have this gap. Suggested fix: keep a separate message cursor (the newest message timestamp or messageId actually included), or move the cursor back by a lag margin and rely on `findDigestForWindow` / messageId de-duplication.

3. **The first-digest `windowStart` filter drops the message that started the session.** `buildTimeline` keeps `m.timestamp >= windowStart` (= `session.startedAt`). A session spawned in response to a user message starts *after* that message, so the message is excluded. The side-effects review (c) says such messages "were digested by the earlier session". That does not hold when no session was live, which is exactly why one was spawned. That user request is never summarised, except where it happens to stay visible in the pane. Suggested fix: allow a small look-back before `startedAt` (for example, messages after the previous session's `lastDigestedAt` on that topic, or a fixed grace of a few minutes).

## Minor notes

- **Self-action registry (`activity-digest-scan`)**: it does call the real `digestDue` and `hashPaneOutput`, and a hash without the digit masking would fail it. That part is a real check. The guardEvidence claim that "the old rule would emit on every scan" is wrong, though. The old check (`lastActivityAt <= lastDigestedAt`) skipped forever after the first save, so it would *pass* boundK 1. The real old failure was overlapping scans losing state. The controller does not model that: it keeps `prior` in memory and never runs `scan()`, so it cannot catch a regression in single-flight or in the state writes. Only the cost unit test covers those. Reword the guardEvidence accordingly.
- The test "a window already digested is not sent to the model again" only works because it freezes `Date`. In production `now` differs on every scan, so `findDigestForWindow` only matches earlier windows that were split out by message boundaries. That is fine, but the de-duplication saves less than the test implies.
- `hashPaneOutput` masks every digit run. A pane whose only change is numeric (test counts, progress percentages, line numbers in a diff hunk header) counts as unchanged. This is acceptable and acknowledged.
- A changed pane whose window is filtered out (`meetsMinimumThreshold`) records no progress and no hash. Every later scan re-runs the partition with no model call, until the window grows large enough. That is cheap and correct.
- `scan()` callers arriving mid-scan share one report object, so a later caller can see `scannedAt` from the earlier scan. This is harmless.

## Round 2 (re-review after fixes)

Code and tests read; vitest not run (lane booked); `tsc --noEmit` clean.
**Verdict: Concur with the review, with one small concern raised (end-of-session path).**

All three round-1 concerns are fixed:
1. Junk/failed windows: `digestWindows` now treats a null parse the same as a throw (`ok = false`). It stops at the first failure and saves progress only through the last good window. It leaves the pane fingerprint unset, so `digestDue` fires again next scan. `failedScans` caps retries at 3, then the window goes to `savePending`. Test "retried a bounded number of scans" checks the first-digest path through the in-memory counter (1 → 2 → give up, 3 calls, 1 pending). The "junk reply on an already-digested session" test checks the fingerprint is kept and the counter resets. Both would fail on round-1 code.
2. Message cursor: `lastMessageAt` is the newest fetched message at or before `coveredUntil`. The fetch, `hasNewTelegram` and the partitioner (`messagesAfter`) all use it, and only `later()` updates it, so it never moves backwards. The late-logged-message test is sound: it stamps messages before the first scan's capture time and expects them digested.
3. Lead-in: the first-digest `windowStart` is now `startedAt − 15 min`, and the trigger-message test covers it. The 15-min lead-in pushes the first snapshot window past `minSessionMinutes` (10), so every new session passes the minimum-size check at once. This changes nothing in practice: a pane capture is already over 500 chars.

Concern raised (small):
- `synthesizeSession` → `digestIfChanged` → `digestWindows(..., giveUp=false)` while `failedScans < 2`. A failure at session end breaks out without `savePending`, and the session then drops out of `sessionsForAgentDigests()` (running only), so no later scan retries it. That final window is lost. origin/main queued a *thrown* failure here via `digestActivity`. This only matters when the pane is still capturable at `sessionComplete`. Fix: force `giveUp` on the synthesis path (one-line change: let `digestIfChanged` take a `final` flag).

Minor notes (no change required):
- `failedScans` counts consecutive *scans* with any failure, not failures of one window. Partial progress does not reset it, so a run of different transient failures can send a window to pending after a single try. This is bounded and acceptable; a per-window count would be more exact.
- `firstDigestFailures` (in memory) never drops a session whose first digest failed once or twice and that then ended without a success. This is a tiny leak; clearing the entry in `synthesizeSession` would close it. A restart also resets the count, allowing up to 3 more tries; that is bounded.
- The cursor uses a strict `>` and inbound stamps come from Telegram's `msg.date`, which has one-second precision. A second message in the *same second* as the cursor message, logged after the scan, is still skipped. This window is very small; a messageId cursor would remove it.
- Pre-existing: a small, non-final message unit that fails `meetsMinimumThreshold` is skipped, and the cursor moves past it. origin/main behaves the same.

## Author response to round 2

- End-of-session concern: fixed. `digestIfChanged(session, final)`; `synthesizeSession` passes `final = true`, so a failed last window goes straight to the pending queue. Test: "at session end a failed last window goes to the pending queue at once". The synthesis path also clears the in-memory `firstDigestFailures` entry, closing the small leak noted above.
- Minor notes accepted as written; the same-second cursor edge and the per-scan (not per-window) failure count are recorded here as known limits.

## Round 3

Concur with the review. `synthesizeSession` now calls `digestIfChanged(session, true)`, which forces `giveUp`, so a failed last window goes to `savePending` at once. The new test ("at session end a failed last window goes to the pending queue at once") would have found 0 pending items on the round-2 code. The `firstDigestFailures` leak is closed. A trivial leftover: the delete is skipped if `digestIfChanged` throws, which is harmless.

## Studio reviewer finding (2026-12-03, reviewer 17a118d9, withheld CONCUR)

After a pane-only FIRST digest, `lastDigestedAt` advances while `lastMessageAt` stays absent, so the cursor fell back to `lastDigestedAt`; a first message with an earlier stamp that is logged afterwards is skipped by both the wake check and the digest read. The late-arrival test set the cursor first, so it did not cover this.

## Author response (round 4)

Fixed in `digestIfChanged`: when a session has no `lastDigestedAt` yet, a pass that covers no message records `lastMessageAt` = the session's window start minus 1 ms (session start minus the 15-minute lead-in), so the cursor never jumps to the capture time. Recorded through the existing monotonic `recordProgress`. Legacy rows (a `lastDigestedAt` without `lastMessageAt`) keep the old fallback, so an upgrade does not wake every live session to re-read its old messages. Tests: "after a pane-only first digest, a first message stamped earlier but logged later is still digested" (fails on the round-3 code: no cursor is recorded), and "state written before the message cursor existed keeps reading from lastDigestedAt".

## Round 4

Reviewer: independent pass (Echo sub-agent), 2026-12-03. I read the code and traced it by hand. I did not run vitest or tsc.

**The Studio finding is closed.** In `digestIfChanged` (SessionActivitySentinel.ts:266-283), a first pass with no `lastDigestedAt` and no message records `lastMessageAt = startedAt − 15 min − 1 ms` through `recordProgress`. The next scan works as follows:
- `hasNewTelegram(floor)` (L288-293) sees any message stamped after the floor.
- The read passes `messagesAfter = floor`, so `buildTimeline` (ActivityPartitioner.ts:121, L159-165) keeps `m > floor`. That is the same as `m >= windowStart`.
- The late message gets its own unit. `attachSnapshot` stretches it to the capture time.

Path by path:
- **First pass that fails at its first window:** `coveredUntil` is undefined, so `recordProgress` (L307-310) only bumps `firstDigestFailures` and saves no entry. The next pass is still a "first" pass. It reads with no cursor and filters on `windowStart`, so the late message is included.
- **First pass that fails after a good window:** an entry is saved with `r.lastMessageAt ?? floor`. A late message is still newer than either value. (A separate loss on this path is described below.)
- **Final/synthesize path:** the same function runs with `giveUp` forced. The floor does not matter after the session ends.
- **Invalid `startedAt`:** `messageFloor` is undefined. A pane-only first pass on a topic with no history saves no cursor, so the code falls back to `lastDigestedAt` and the original gap reopens. In the same case `attachSnapshot` gets `openFrom = now` (ActivityPartitioner.ts:125), which gives a zero-length window. This is minor because sessions always carry an ISO `startedAt`. A fallback cursor (for example the epoch) would close it, but this is optional.

**Test trace.**
- "after a pane-only first digest…" (cost test L199-221):
  - Scan 1: no messages, so one unit `[start−15m, now1]` (PANE > 500 chars, about 75 min). That is 1 call, and the cursor is the floor, which is below `started`.
  - Scan 2: the pane is unchanged, and `hasNewTelegram(floor)` is true because msg1 (start+10m) is after the floor. The unit `[msg1, now2]` carries the pane, so `meetsMinimumThreshold` passes on content > 500 (and on the ≥ 10-min span) and the unit is not dropped. The prompt includes `telegramContent` (L623-625). That gives 2 calls, and the prompt contains "message 1".
  - It passes now. On the round-3 code it fails at `expect(st.lastMessageAt).toBeDefined()`, and even without that check, `hasNewTelegram(now1)` would return false (msg1 is before now1), giving 1 call.
- "state written before the message cursor existed…" (L223-238): the row has a `lastDigestedAt` and a matching hash, so `floorIfFirst` is undefined and the cursor is `digestedAt`. msg1 (now−50m) is older than that, so the result is `unchanged` and 0 calls. It passes. It would also pass on round-3 code: it guards the legacy fallback, it does not prove the fix.

**Regression checks.**
- **Extra model calls:** none. The floor is written only when the first pass found no message at or before `coveredUntil`. Any message newer than the floor therefore was not present at that pass, so waking on it is real new activity.
- **Monotonicity:** `later()` holds (L301-305). The floor is only written when no entry exists, so it can never lower a saved cursor.
- **A message stamped before the floor:** it is excluded. That is intended, because it belongs to an earlier session.
- **Legacy rows:** they keep the `lastDigestedAt` fallback, so the pre-change gap stays for them until one of their messages is digested. This is acceptable and stated.

**Concern: a partial failure drops the boundary message (present since round 2, not added by round 4).** This sits in the failed-pass path that this round was asked to check.
- `splitAtBoundaries` (ActivityPartitioner.ts, `flushUnit(event.timestamp, …)` followed by the push into the new unit) ends unit N at the timestamp of message X. X then opens unit N+1.
- Suppose unit N+1 fails with `giveUp` false. `coveredUntil` is X.ts. The cursor loop (SessionActivitySentinel.ts:419-422) keeps `m.timestamp <= coveredUntil`, so `lastMessageAt` becomes X.ts.
- Every later read filters `m > X.ts`, so X is never digested and never queued. The rest of unit N+1 is retried, but without X.
- This needs a multi-unit pass (a 30-min pause, more than 60 min of messages, or a "next task" message) plus a model failure on a later unit. Both happen in normal use.
- Fix: use `m.timestamp < coveredUntil` in that loop. On a clean pass the last unit ends at the capture time, so this changes nothing there. A test: two message groups more than 30 min apart, the second reply is junk, and the next scan's prompt must contain the first message of the second group.

**Side-effects item 8 accuracy.**
- The text says the cursor of a message-less first digest "starts at its own window start". That holds only when the topic has no earlier history.
- The cursor loop (L419-422) counts every fetched message at or before `coveredUntil`, including older topic history that the `windowStart` filter left out. On a long-lived topic the cursor therefore becomes the newest *pre-session* message, which is below the floor.
- This still closes the finding (the cursor is even lower). The side effect is that a late-logged message stamped between that old message and the lead-in now enters this session's digest.
- Using `later(r.lastMessageAt, floorIfFirst)` at L281/L283 would make the code match the text. Alternatively, count only messages at or after `windowStart` in the loop.
- "The newest message inside the digested windows" is likewise looser in code: it means messages at or before `coveredUntil`, which includes the boundary message above.
- The invalid-`startedAt` fallback is not mentioned.

Verdict: CONCERN — a failed later window drops its first message forever because the message cursor uses `<= coveredUntil` (SessionActivitySentinel.ts:421); change it to `<`, add a test, and tighten side-effects item 8.

## Author response to round 4

- Concern fixed: the message cursor now counts only messages stamped strictly before the covered end (`m.timestamp < coveredUntil`), so the message that opens a failed next window is re-read. Test: "when a later window fails, its first message is read again on the retry" (two message groups 48 minutes apart, a junk reply for the second window; on the round-4 code the retry prompt lacks message 10).
- The first-digest cursor is now `later(newest covered message, window start)`, so pre-session topic history cannot set it below the session's own window start; side-effects item 8 now says exactly this, and names the unparseable-start fallback.

## Round 5

Reviewer: independent pass (Echo sub-agent), 2026-12-03. I read the code and traced it by hand. I did not run vitest or tsc.

**(1) The round-4 concern is closed.**
- The cursor loop in `digestWindows` (SessionActivitySentinel.ts:423-428) now keeps only `m.timestamp < coveredUntil`.
- `splitAtBoundaries` always puts the message that triggers a flush into the next unit (`flushUnit(event.timestamp)` runs first, then the message is pushed). Any other messages with the same stamp also land in the next unit, because the first of them is the one that trips the pause or time check. So no message of the last good unit can sit exactly at `coveredUntil`, and every message of the failed unit is at or after it. The failed unit's messages are all re-read, and nothing from the good units is.
- Trace of "when a later window fails, its first message is read again on the retry":
  - Messages are at start +10/11/12 and +60/61/62 minutes. The window start is start−15m, so all six pass the `>= windowStart` filter.
  - At msg10, `minutesSinceLast` is 48 (at least 30) and `minutesSinceStart` is 50 (under 60). That gives a `long_pause` flush, so unit A is [+10, +60] with 3 messages.
  - Unit B starts at +60 with msgs 10–12. `attachSnapshot` adds PANE and stretches B to now1.
  - `meetsMinimumThreshold`: A passes on its 50-minute span (3 messages is under 5). B passes on span and content.
  - Call 1 (A) is valid. Call 2 (B) is junk, so `digestUnit` returns null. `failedScans` is 0, so `giveUp` is false; the pass breaks with `coveredUntil` = +60.
  - Cursor: messages under +60 are 1–3, so the cursor is +12. `laterOf(+12, start−15m−1ms)` = +12. The test's `lastMessageAt` assertion holds.
  - Scan 2: `lastOutputHash` was not saved, so `digestDue` is true. The cursor is +12, so msgs 10–12 are fetched and kept. That makes one unit [+60, now2] with PANE. Call 3's prompt holds `telegramContent` (L629-631), which contains "message 10". Calls = 3. **It passes.**
  - On the round-4 code (`<=`), the cursor is +60. The `lastMessageAt` assertion fails, and the retry fetch (`> +60`) drops msg10. **It fails, as intended.**

**(2) Clean pass: no skipped message, no new double digest in practice, no extra model call.**
- A lower cursor can only re-read messages, never skip one, so `<` cannot cause a skip.
- On a clean pass the last unit ends at the capture time (`attachSnapshot`). Every message fetched before that capture is stamped earlier, so the cursor equals what `<=` would give.
- Edge case (minor, not a concern): if the newest message is stamped at or after the capture time, that message is left out of the cursor. A row relayed from another machine whose clock runs ahead could do this. The last unit then ends at that message's stamp, and `<` excludes it. The next scan sees it as new (`hasNewTelegram`), which costs one extra model call and repeats that message in the next digest. It settles after one scan, because the next window ends at the new capture time.
  - Local log rows are stamped `new Date()` on this machine before the fetch, so this needs cross-machine clock skew of a few seconds that lands on the capture.
  - The existing test "a new Telegram message wakes an unchanged pane" uses future stamps and so hits this path, but it only asserts 2 calls.
- `laterOf(…, floorIfFirst)` adds no model calls. It only applies when there is no `lastDigestedAt`, and it only raises the cursor.

**(3) Earlier tests still hold by hand.**
- Late-logged: scan 1 gives one unit [m0, now1] with 5 messages. The cursor is m4, since m4 < now1 and `laterOf(m4, floor)` = m4. The assertion holds. Scan 2 fetches the 6 new messages (all after m4). The unit has 6 messages (at least 5), so there are 2 calls.
- Pane-only first digest: there are no messages, so the cursor is `laterOf(undefined, floor)` = start−15m−1ms. It is defined and earlier than `started`. Scan 2: `hasNewTelegram(floor)` sees msg1. The unit [msg1, now2] gets PANE and spans about 50 minutes. That gives 2 calls, and the prompt contains "message 1".
- Legacy row: `floorIfFirst` is undefined and the cursor is `digestedAt`. msg1 is older, so the result is `unchanged` and 0 calls.
- Trigger message: the `>= windowStart` filter keeps only the trigger message. The pre-session msg0 no longer lowers the saved cursor, because `laterOf` lifts it to the floor. The prompt includes msg1 and excludes msg0.
- Bounded junk retries: on the first two passes `coveredUntil` is undefined, so `recordProgress` only bumps `firstDigestFailures` (the floor is not saved, which does no harm). The third pass has `giveUp` set, so the window goes to the pending queue and the hash is saved. After that the result is `unchanged`. That is 3 calls (at most 4) and 1 pending item.
- The other tests do not depend on the cursor and are unaffected: session-end queue, junk on an already-digested session (`floorIfFirst` is undefined there, so `lastMessageAt` is unchanged), monotonic progress, single-flight, unchanged/changed pane, repeat window, and the three partitioner tests.

**(4) Side-effects item 8 is accurate.** "Strictly before the end of the last digested window", the boundary-message rationale, "never set below its own window start", the message-less first digest, the legacy fallback and the unparseable-start fallback all match the code.
- Nit 1: the floor is the window start minus 1 ms, so that a message exactly at the window start passes the strict `>` read. "Never below" is right in effect.
- Nit 2: with an unparseable start, the cursor falls back to the capture time only when that first digest held no message. Otherwise it is the newest covered message. The sentence reads correctly in context.
- Optional: the `digestWindows` doc comment (L360) still says "newest message inside the covered windows". The loop comment right below it is the precise version.

Verdict: CONCUR
