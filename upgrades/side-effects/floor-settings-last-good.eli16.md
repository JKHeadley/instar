# A slow GitHub connection no longer holds the merge floor for minutes at a time (plain-English overview)

**Change class:** correction — corrects: observed: on 18 Dec the GitHub settings reads failed in 33 slow spells of 68-202 s (30 TLS-handshake timeouts) and each one held the local merge floor as settings-unreadable, 59 min 45 s in all; the single re-read inside the 30 s budget recovered none, and at 18:00:59 PT a rules read that answered in time was dropped because a sibling read was late — surface: Local Verify merge floor (FloorGate settings refresh)

## What this is

Before a change lands, our test line reads a few GitHub settings (the branch rules and who may bypass them). If a read fails, the line holds every landing until a read succeeds. On 18 December the connection to GitHub had 33 slow spells of one to three minutes, mostly handshakes that timed out. Each one held the line, 59 minutes 45 seconds in all, even though the settings had not changed. The quick retry we added earlier (#4758) helps only with brief blips (1 of 4 failed reads recovered since it went live); the long spells outlast it.

## What changes

When a read fails only because the connection was slow, the line now uses the last good reading, if that reading is at most five minutes old. It still tries a fresh read every time. A real error from GitHub, a garbled answer, or any answer that differs from the last good reading still holds the line, and the old reading is thrown away. A reused reading never counts as fresh, so after five minutes the line holds until a fresh read succeeds. GitHub also checks its own rules when the change merges, so an old reading cannot let through something the current rules forbid.

A second fix: a re-read that answered in time is no longer thrown away just because another read was slow.

## Why it matters

Fewer and shorter holds on the test line during slow network spells, with the same protection.

## How to undo it

Revert the change. Nothing stored needs repair.

## Seen before

- **Searched:** the merge-floor settings records.
- **Found:** 2026-12-11 (floor-settings-say-why), a settings-unreadable hold says why; 2026-12-18 (floor-settings-reread, #4758), a read that failed on transport alone is read once more within 30 seconds.
- **Differs:** those explain the hold and retry inside the same spell; this lets a slow spell use the last good reading for at most five minutes.

## What to decide

Nothing for the owner.
