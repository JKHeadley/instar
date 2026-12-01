# Desktop readiness check signs at send time — plain overview

## What this is

When you open remote desktop from one machine, that machine first asks each other machine "is your desktop ready?". Every such request between our machines is signed and carries a number that only goes up. The receiving machine remembers the highest number it has accepted from each sender and refuses anything lower, so an old request can never be replayed.

The readiness question was signed first, then the sender tried its routes in order. If the first route was dead, it spent up to a second finding that out before sending the same signed request on the next route. Meanwhile the sender kept sending other signed requests, which arrived first with higher numbers, so the readiness question arrived "too old" and was refused. On 2026-11-29 this made the Mama PC show "could not check" every time, even though its desktop was ready.

## What changes

- The readiness question is now signed right before it is first sent, after any check of which route is alive, so it carries a fresh number.
- If that send fails and another route is tried, the same signed question is reused. So if the first copy did arrive after all, the receiver refuses the second copy instead of answering twice, exactly as before.
- Requests that make the other machine do something (setting up, opening a session) are unchanged.

## Safeguards

The receiving machine's checks are unchanged. Tests check the signing order, the reuse on a second route, and that only the readiness question uses it. Rolling back is a plain revert.
