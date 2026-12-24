# A repeated second try no longer orders a full check of main: side effects

**Change class:** correction — corrects: observed: with monitoring.localVerify.mainCheckByClock on, three landings between 23 December 2026 23:48 PT and 24 December 05:04 PT ordered a full check of a healthy main at once because a test file in their own run had needed a second try twice within 24 hours — surface: such a check waits for the clock like all others

Tier 1. Files: src/localVerify/LocalVerifyService.ts (one condition removed, two comments), src/data/awareness/local-verify-main-check-by-clock.md (text), one test file, upgrades/next/main-check-repeat-retry.md (release note).

- **Harm removed.** Three orders in a little over five hours. The one of 03:46:46 PT ran from 03:53:22 to 04:28:32, 35 minutes, for this reason alone. The one of 23:48:31 PT was taken over by later landings and did not run on its own. The one of 05:03:55 PT fell together with a second cause, which main-check-clock-only removes.
- **Smallest change.** The exception for this case is taken out of one condition. Nothing is added.
- **Left out on purpose.** The refusal of the credit, the loss of the record of the last clean check, the report to the repairers and the 24 hours all stay as they are. Older texts still name earlier time limits (local-verify-main-on-peers.md and the design text behind it); that is not this harm.

## Review

- **Over-block.** None. No landing waits for this.
- **Under-block.** A change that makes a test unstable is found by the clock's check, up to four hours later than before. That change was tested in full and passed, and a landing with no usable test of its own already waits for the clock; this one has more proof, not less.
- **Layer and authority.** The condition sits where the check was ordered. It decides when main is checked, not whether a change may land. See docs/signal-vs-authority.md.
- **Interactions.** With the switch off, with main in doubt or red, or with no clock running, the check is ordered at once, as before. The record of the last clean check is still dropped, and the clock's check brings it back; until then landings get no credit and a pair of changes in which this machine itself is the second worker cannot open.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: only the machine that leads the test line orders checks of main, and the record says what that machine tested itself.
- **Migration.** No separate step is needed. Existing agents get the changed condition as part of the program with their normal update, the same way as new ones; the texts for agents are written again on every update. No setting, stored file, hook or skill changes its form, so nothing on disk has to be converted.
- **Rollback.** Revert the commit, or set the switch to false. Nothing is stored.

## Seen before

- **Searched:** the places that order a full check of main, and open and recent changes to them.
- **Found:** #5027, which left refused credits to the clock and kept this exception, and main-check-clock-only, which names it as not changed.
- **Differs:** the exception was kept before its cost was counted.

## Constitution check

Run once on 24 December 2026 at 13:07 UTC (111 standards, one finding):

- **Migration Parity:** how existing agents get the change was too short in the text. It is answered above.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
