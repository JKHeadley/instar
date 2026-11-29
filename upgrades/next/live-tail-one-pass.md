<!-- bump: patch -->

## What Changed

The lead machine's live-tail copier, which keeps each standby machine's copy of every conversation fresh, now runs one pass at a time. Before, its five-second timer started a new pass even when the last one was still sending. On a busy lead machine the passes overlapped, their signed requests reached a standby out of order, and the standby refused them as possible replays. The refused conversations then retried and made more traffic. On 29 November one standby refused 259 requests in 25 seconds this way. Now a regular tick that finds a pass still running is skipped, and a planned handoff's forced copy is never skipped: it waits for the running pass, then sends its own final copy.

## What to Tell Your User

If you run Echo on more than one machine, the standby machines' copies of your conversations stay fresh with far less traffic between machines, and a busy lead machine no longer floods them. You don't need to do anything.

## Summary of New Capabilities

The live-tail copier runs one pass at a time and logs when it skips a tick because the previous pass is still running.

## Evidence

Mama PC's security log recorded 259 replay refusals of Studio requests between 23:12:10 and 23:12:35Z on 2026-11-29, and the Studio's server log named Mama 104 times in that window, 101 of them from the live-tail transport. tests/unit/LiveTailSource.test.ts adds four tests: a tick during a running pass is skipped and only one send is ever in flight; a forced handoff pass (both through flushAll and through pushTick({ force: true }), the path the handoff really uses) waits and keeps per-topic sequences intact (1 then 2); and a pass that throws clears the guard.
