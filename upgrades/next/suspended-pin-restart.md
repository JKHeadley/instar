# A suspended pin no longer keeps a stopped conversation down

## What Changed

A conversation can be pinned to one computer. When that computer goes away and another one takes over, the pin is suspended. The restart of a stopped conversation ignored that: without a recorded owner it was refused with the name of the computer that is away. A suspended pin is now skipped there, as it already is everywhere conversations are moved.

## What to Tell Your User

After a restart of your computer, a conversation that was once pinned to a computer that is away starts again by itself.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seen twice in use: on 26 and on 27 December 2026 the same conversation was refused its restart because of a pin that had been suspended since November. One new case fails without the change and passes with it: no owner, a suspended pin to another computer, the conversation starts. The existing cases show that a live pin and a remote owner still refuse. All computers in the tests are invented.
