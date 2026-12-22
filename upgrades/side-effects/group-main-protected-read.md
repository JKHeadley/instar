A 51-minute local check passed while the verifier could not identify the current main branch. It left no usable baseline.
Keep its evidence until the next protected read, retry temporary failures when looking up a late landing and isolate the process scan in the diagnosis test.
Keep the same limits on credit, leave ordinary lookup deadlines alone and make no change to the production process scan.
# Side-Effects Review — Recovering a Clean Main Check

**Version / slug:** `group-main-protected-read`
**Change class:** correction — corrects: observed: a clean local check lost its eligible parent evidence when the branch read failed — surface: local verification of main at completion and dispatch

## What this composition holds

One full Studio check passed after a failed main read. The next protected read replaced the queued change with its release. The head at the health write was not logged, so this sequence alone cannot prove how much work the repair would have saved.

## Decision points

Only a clean complete local result can supply the missing parent evidence. Save it in memory after the health and retry records succeed. Take it before awaiting the next protected read, even if that read fails. A later completion supersedes it. The queued head must change, the owner must still hold the lease and the evidence must match the last green result and saved records. The normal retarget proof has 30 seconds. An explicit rerun or a pinned confirmation keeps its full check.

The separate late landing metadata lookup gets at most four attempts within 120 seconds. Release tree and delta checks can take additional time. Only selected temporary network errors or timeouts qualify. A changed owner or changed parent stops the retry. Under persistent failure, ordinary verification can start later. The process scan test runs the real command without its two-second timeout and checks the requested timeout and output limit separately. The test still has its own 120-second limit.

## Self-action

A failed protected read consumes the opportunity. No background loop starts. The existing proof checks the landing, including the certified release when applicable. A lookup cannot award credit on its own.

## Class-Closure Declaration

Class `unbounded-self-action` has closure `guard`. The next protected read consumes the deferred result once. The existing proof deadline remains in force. A late child metadata lookup can make at most four attempts in 120 seconds under the same owner. The clock and owner tests in tests/unit/localVerify/mainCommitRead.test.ts check this limit. No timer schedules another round.

## Signal vs authority

A clean local result can supply a dated baseline. The landing still needs its own proof. The process test has no effect on installed behavior.

## Multi-machine posture

Both dispatch paths use the protected read. The verifier rejects a change of lease or generation. The temporary evidence stays with the local process and disappears on restart.

## Rollback cost

Revert the change and install matching verifier versions. A failed read may again cost a full check. No new stored fields need migration.

## Related work

The queued retarget proof from #4603 checks the exact tree before starting a replacement run. The retry history change in #4948 affects direct baseline eligibility. This correction retains the existing eligibility checks and requires a clean parent for the deferred path.

## Second-pass review

**Reviewer:** Ladder Operations independently passed all three changes in 1fd89a81 on patch 849874ec. The two-minute limit applies to metadata only. The separate release reads can take longer.
