<!-- bump: patch -->
## What Changed
Local Verify's dispatcher now honours a binding planned gap. Before it starts a check on a test machine, or hands one to a peer, it asks the planned-gap record: inside a gap's window nothing new starts on that machine; in the drain before it only a check expected to finish first starts, except a ladder car (the merge-throughput label), which only the window holds; a `main` check is held only by a gap approved to hold main. Each held check gets one held-back row per gap, PR and head (shown on `GET /local-verify/planned-gaps`), and it starts by itself when the gap ends. A check already running is never stopped. A window is now at most 30 minutes (was 24 hours), and one booker's next gap on a machine must start at least 10 minutes after that booker's previous gap ends unless it carries the Chief's basis message. `scripts/local-verify-book-gap.mjs` books, releases and lists gaps and prints the exact booking message. Nothing binds until `monitoring.localVerify.plannedGaps.bookerSession` is set, so admission is unchanged until then.

## What to Tell Your User
Nothing changes unless a test-machine window is booked. When one is, checks wait for it instead of taking the machine, and start again on their own when it ends.

## Summary of New Capabilities
- A booked planned gap now holds Local Verify starts and peer hand-offs on its machine; the held check starts when the gap ends.
- Planned gaps are at most 30 minutes, with 10 minutes between one booker's gaps on a machine.
- A booking script for planned gaps.

## Evidence
Not run here (see the side-effects file's "Not run"). Planned gaps shipped in #4322 (6 Dec 2026) with no caller of the admission check.
