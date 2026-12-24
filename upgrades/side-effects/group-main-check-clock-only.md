# With shared checks on, only the clock orders a full check of a healthy main: side effects

**Change class:** correction — corrects: observed: with monitoring.localVerify.mainCheckByClock on since 23 December 2026 21:44 PT, three full checks of main started past the clock right after it had turned green, on 24 December at 00:30:31, 02:10:09 and 03:23:13 PT, 54, 46 and 30 minutes long — surface: such a check waits for the clock like all others

Tier 1. Files: src/localVerify/LocalVerifyService.ts (one condition, two small helpers), src/localVerify/peerTrust.ts (one number), src/data/awareness/local-verify-main-check-by-clock.md (one word group), three test files, upgrades/next/main-check-clock-only.md (release note).

- **Harm removed.** Three needless full checks in one night, started within 12 seconds after main had turned green: 54, 46 and 30 minutes, on a machine where drafts and builds wait meanwhile. And the clock itself: by calculation about 9 checks a day at 2.5 hours, about 6 at 4 hours.
- **Smallest change.** With the switch on and main healthy, a missing record of the last clean check no longer orders a check of its own. A check that a landing queued only because main was red is taken out of the line when main turns green, and the landing is left to the clock. The upper limit of the clock goes from 2.5 to 4 hours.
- **Left out on purpose.** Any change to what a check runs, to the credits, to the repeat after a red, and to how old a saved proof may be after a restart. That last limit used the same number and now has its own name with the old value of 2.5 hours.

## What is known and what is inferred

- Known from the line's log: the order at 00:42:45 PT has no refused credit before it, and the code has one place that orders a check without one: the missing record. That it came from there is concluded from this. It did not run on its own; its place in the line was taken over by later landings and led to the check at 02:10:09.
- Known, and not changed here: a landing whose own run needed a second try for a file that had needed one within 24 hours still orders its own check. That happened at 23:48:31 PT on 23 December and at 03:46:46 PT on 24 December.
- Known from the line's log: ca9f05f8 landed during the red, was queued at 01:50:56 PT and started in full as its successor 22ef0c9e at 02:10:09. The same happened with 55aca943 at 00:30:31 and c735d9c1 at 03:23:13.
- Known, counted by Small Failures: 16 failed checks of main from 10 to 24 December, none of them a real fault.
- Calculated: 9 and 6 checks a day. It is counted after the install.

## Review

- **Over-block.** None. No landing waits for this record. Without it a landing gets no credit and is left to the clock.
- **Under-block.** A fault that shows only in main is found up to 90 minutes later than before. With the switch off nothing changes except the limit of the clock.
- **Layer and authority.** The condition sits where the check was ordered. It decides when main is checked, not whether a change may land. See docs/signal-vs-authority.md.
- **Interactions.** Only an ordinary waiting check is taken out: a repeat, a deliberate check, a check of single files and one being handed to another machine all stay. One that is just being started here leaves cleanly: the start sees that it is no longer next and goes on with the line. While main is red every landing keeps its own check, so a red main still finds its way back to green by itself. The alarm for an unchecked main stays at 6 hours. With 4 hours for the clock and the measured 37 to 54 minutes for a check, one repeat still fits; if checks get slower, the clock gets shorter by itself, as before. Peers may be offered main up to 4 hours after this machine's own check, instead of 2.5. A restart or install that finds main still on its last checked state, without a valid saved proof, orders a check at once, as before. Proofs count for 2.5 hours and the clock now runs up to 4, so a restart in the hours between can order one check more than before. A pair of changes in which this machine itself is the second worker cannot open without the record: before for about 40 minutes, now until the clock's check. A pair with another machine as second worker does not ask for it.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: the record says what this machine tested itself. Shared, one machine's green would count as another's, and comparing the two is how a faulty machine is found. The machine that leads the test line checks main and keeps the record. After a move of the lead a machine without a check of its own orders one at once, as before.
- **Migration.** No separate step. Both values are in the program and reach existing agents with the normal update; the text for agents is written again on every update. No setting or stored file changes its form.
- **Rollback.** Revert the commit, or set the switch to false for the first half. Nothing is stored.

## Seen before

- **Searched:** the four places that order a full check of main, the clock, the uses of its limit, and open and recent changes to them.
- **Found:** #5027, which left refused credits to the clock.
- **Differs:** it did not cover the order for a missing record.

## Constitution check

Run on 24 December 2026 at 09:29 UTC on the first version (111 standards, one finding: Migration Parity, answered above) and at 10:11 UTC after the waiting check was added (111 standards, two findings):

- **An Instar Agent Is Always a Multi-Machine Entity:** the reason for a local record was missing. It is given above.
- **Judgment Within Floors:** the fixed times. They are only outer limits: the clock follows the measured length of the checks and gets shorter when they get slower. 4 hours is what the existing 6-hour alarm leaves after a check and one repeat; 6 and 2.5 hours are not changed here. No change is refused by any of them.

## Second-pass review

**Reviewer:** Echo's session for small failures and big delays, not the author. It read the source twice: PASS. The session for ladder operations reads the sealed commit.
