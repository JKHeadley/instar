# Fake-clock waits that depend on real work are limited by real time

**Change class:** correction — corrects: observed: #4719 (head 9c0c0b22) failed on 14 Dec 2026 at tests/unit/console-chats-page.test.ts:486, "expected 1 to be 2", because a wait loop counted fake-clock steps while the retried request it waited for needs a real device signature; on a loaded Studio the loop ended first — surface: unit test waits only

## Decision

#4713 put tests/unit/console-chats-page.test.ts on fake timers that also follow the real clock, so `flush(ms)` advances the fake clock instead of sleeping. Three waits kept their fixed-count loops (`for (i < N && !done) await flush(...)`). Each loop now ends after N fake steps, which takes milliseconds of real time, while the thing it waits for needs real work: a device signature on Node's crypto pool, a repaint after a fetch. On a loaded machine the loop ends first and the next assertion fails. That is the #4719 failure.

The three waits (the 202 retry case, the list-retry title case, the list401 status-answer case) now use `vi.waitFor`, which runs on real timers: each try moves the fake clock on by the old step size if the condition is not met yet, then checks it; the limit is 10 seconds of real time. In the 202 retry case the duplicate check now also waits until the page has read its events feed at least once after the delivery (the feed then carries the delivered copy) and until the sent bubble is on the page, so "shows once" cannot pass on an empty page; the request-id check and the final 20 fake steps before counting stay.

The class, checked across the seven files #4713 moved off real waits: tests/unit/spawn-resume-fallback.test.ts has the same shape (`advanceUntil`: a bounded count of 100 ms fake steps whose exit depends on the spawn path's real work); it now uses the same `vi.waitFor` form with its existing limit as real time. Cleared by reading: AutoUpdater-steward-restart (the fake advance is followed by awaiting the real promise, so under load it only waits longer), KeyRevocation (no clock change; shared derived keys), autonomous-stop-hook-realcheck (waits on a real process with a real-time helper), dangerous-command-guard-fail-closed (concurrent real child processes, no fake clock), lifeline-lock-identity (a worker reaps a real child; no fake clock).

## Side effects

Over-blocking would show as a 10-second wait before a failure that used to come at once; a passing run is as fast as before, because each try advances the fake clock just as the old loop did. Under-blocking: none added; every wait still ends in the assertion it guarded.

Left as is, stated: spawn-resume-fallback's two "no resume failure" checks advance the fake clock 4 seconds and then assert nothing happened; on a very slow machine the probe may not have run yet, which would let the check pass without proving anything. It cannot cause a false failure, so it is outside this fix.

## Interactions and rollback

Test files only. No product code, fixed-wait allowance or installed file changes. Revert the two test files to restore the previous waits.

## Test and awareness inventory

All existing cases and assertions remain; two waits were added before the duplicate count. No user capability changes.

## Seen before

- **Searched:** tests/unit/console-chats-page.test.ts history, #4713's records, local-verify.jsonl for this file.
- **Found:** 2026-12-14, #4713 (console-chats-page-clock) moved the file to fake timers; its record says the retry tests wait for the second signed read, but this loop still counted fake steps. No earlier failure of this file in the local-verify journal.
- **Differs:** that change made the file fast; this one bounds its waits by real time so it stays correct under load.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 14 Dec 2026: concurred. vi.waitFor uses real timeout and interval handles; the retry case checks both posts, the same request id, a feed read after delivery and exactly one bubble; the title, key lookup and spawn waits require their actual results. Noted, not a hold: vi.waitFor also advances fake time by 10 ms per poll, and the case's 15-second limit caps its three sequential waits together. Turns' focused screen on an idle machine: 65 of 65 passed.
