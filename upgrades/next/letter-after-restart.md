# A typed message survives the restart of its conversation

## What Changed

Before: the resend looked for the ended session, gave up and told the sender, although the conversation was running again. After: the resend reaches the next session of the same conversation once. If the conversation does not come back in time, the sender is told, as before.

## What to Tell Your User

When another agent session wrote to me just before I was restarted, the server now types that message again into my next session.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A message that had been typed into a session was lost when that session ended before reading it. The resend after five minutes looked only for the ended session, also when the conversation had been running again for minutes. Counted from the message store: 24 messages to standing conversations from 2026-12-19 to 2026-12-26, three of them on the last day. Each sender got a notice; the message itself never arrived. New cases: 5 in tests/unit/delivered-means-read.test.ts. Planned failures on the code before this change: exactly 3 of them, "reaches the next session of the same conversation, once", "waits for a conversation that is not back yet" and "tells the sender once when the conversation never comes back"; the other two describe what must stay unchanged. With the change, joined with main of 26 December, 548 unit, 273 integration and 141 end-to-end cases pass and none fails (1 skipped); the silent-fallback check and the fixed-wait check are among them. All 58 lint steps and the type check pass. The typing, the sessions and the clock are stand-ins. The retry loop, the router, the message store and the address rule are the real ones.
