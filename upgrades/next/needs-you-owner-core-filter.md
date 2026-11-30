<!-- bump: patch -->
## What Changed

With the owner-admission gate switched on (`needsYou.ownerAdmission.enabled`, off by default), the Needs-you list now hides only requests that the source's own records prove are not for the owner. Those are repository backups, merging, agent-only health and context notices, the Chief of Staff's check-in reminders and "looks done" confirmations, agent-internal work cards, and one-off agent coordination requests. Every other request stays exactly as it was, with its working link. Clients that send no contract header or `in-place-v1` (the installed Mac and iPhone builds) get today's list format minus that noise; the "update required" (426) answer is retired. Clients that send `in-place-v2` (the console strip from this release) get schema 2. Kept rows are marked `legacy` with their existing links, attention rows carry their attention item id, and pending owner-approved actions are typed rows. Chief of Staff wait cards now store whether they ask for an answer or a confirmation, and existing cards get this field once. The in-place action contract gains a question-answer kind and fixed copy for code-owner approvals, card approvals, card questions and phone sign-ins, ready for the source adapters that follow.

## What to Tell Your User

Nothing changes unless the Needs-you cleanup is switched on. When it is, your list on the Mac, the phone and the dashboard is shorter: my own housekeeping and "this looks done" notes drop out, and everything that really needs you stays exactly where it was, with the same link.

## Summary of New Capabilities

- The Needs-you list can hide proven agent work for every app version, without hiding anything that might be a real request.
- The dashboard's Needs-you strip shows in-place actions and ordinary links side by side.

## Evidence

Unit tests in `tests/unit/needs-owner-source-adapters.test.ts` show four things: with nothing hidden, the gated schema 1 answer is byte-identical to the flag-off answer; each proven non-ask is removed while every kept row is byte-identical to today; no read answers 426; and schema 2 rows carry the legacy marker, `askId`, unique ids, and a cursor bound to its contract. `tests/unit/chief-of-staff-wait-cards.test.ts` shows that the wait kind is stored on create and backfilled once without moving the mirror fence.
