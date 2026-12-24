# Side-Effects Review — Second Try in a Rented Pair Run

**Version / slug:** `group-rental-second-try`
**Change class:** correction — corrects: observed: one paired verification of 107,374 tests was lost to three time limits — surface: local verification of ordered changes

## What this composition holds

Three time limits among 107,374 tests cost one paired run on 23 December, 32 minutes and its rented server; of main's 56 checks with second tries since 19 December about 35 would have been allowed under this rule.
Give a joined rented lane the ordinary second try, let the signed result name it, and run the small Mac's groups one after another.
Left out: a wider rule for which files may run again, retries on the rented machine, any change to the booking, the controller, the guest or the signature.

## Decision points

After both halves are joined and saved, each lane with failed files goes through the existing eligibility check and decision, with the existing limit of files. Eligible files run alone on the peer, inside its suite slot. The lane turns green only when every failed file passes. The result check accepts a result that names its second tries. It still refuses one whose second try was cut off.

## Over-block and under-block

A file the change may reach is refused, as in ordinary runs. Both files that failed on 23 December would have been refused, so this change alone would not have saved that run. A failure that happens only on Linux can pass alone on the Mac. The ordinary run on the Mac would not have seen it either, and main's own check still follows every landing.

## Self-action

No new timer, order, server or loop. At most the existing number of files runs once more in an already admitted run. The second try ends 30 seconds before the booking or the run's time limit does.

## Class-Closure Declaration

The class is a run path without the safety nets of the ordinary path. The rented path now calls the same functions as the ordinary lane instead of holding a second copy of the rule.

## Signal vs authority

A second try is evidence about the failed file only. The existing eligibility rule decides. The signed answer of the rented machine is saved unchanged before the second try, so the first failure stays readable.

## Multi-machine posture

The coordinator and the peer must run the same version before the next paired run. An older coordinator refuses a result that names second tries and the second change runs again, which is today's outcome.

## Team posture

There is no new public surface, permission or data transfer.

## Rollback cost

Reinstall the previous version on the coordinator and the peer after active work ends. No state conversion is required.

## Related work

A separate change raises the setup limit of integration tests to 60 seconds. It addresses the two failures on the rented machine directly.

## Constitutional review

The review of 111 standards raised Rule 57 about the 30 seconds kept back at the end. They protect an answer: a second try that ran to the last moment would leave no time to write and sign the result, and the whole run would be lost instead of red. A retry that needs the last 30 seconds of a booking of more than an hour has not been seen.

## Second-pass review

**simplestRobustRoute** Reuse the ordinary eligibility check, decision and isolated run. Running groups in turn needs one chained promise.

**Reviewer:** the Ladder Operations session (not the author) read the draft with patch sha256 bbea277b on 23 December 2026 and passed the code. Only test files and papers changed after that reading.
