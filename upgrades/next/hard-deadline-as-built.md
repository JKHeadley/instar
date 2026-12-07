<!-- bump: patch -->
## What Changed
The written description of a promise's hard deadline now matches what Instar actually does. The comments on the commitment record and the promise follow-up (beacon) code, and the promise follow-up spec, said or implied that a promise expires when its hard deadline passes. That was planned but never built. They now name the main things that read the hard deadline: the beacon's "deadline is near" line, the age and operator-wait expiry sweeps (which leave a promise alone while its hard deadline is still ahead), and the due time and overdue flag on the mobile card. They also note that the hard deadline is often set automatically from a stated duration, so it is not always a time someone promised. No code path, setting or stored record changes.

## What to Tell Your User
Nothing changes in how promises behave. A promise was never closed automatically just because its hard deadline passed, and that is still true; the documentation now says so plainly instead of describing behaviour that did not exist.

## Summary of New Capabilities
No new capability. Existing deadline behaviour is now described accurately in the code comments and the spec.

## Evidence
The diff to src/ changes only comment text in src/monitoring/CommitmentTracker.ts (the hardDeadlineAt field comment) and src/monitoring/PromiseBeacon.ts (one end-of-line comment); the rest is spec text. The full test suite passed on the M5 on head 8bb75d30014100959f82b75667e47d3047dfdc65, and the installed change-class check accepted that head's signed empty behaviour measurement.
