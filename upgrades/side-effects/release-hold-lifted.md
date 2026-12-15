# Side-Effects Review — Stable publication resumes: the release tier moves from hold to patch, with the legacy-updater residual disclosed

**Version / slug:** `release-hold-lifted`
**Date:** `2026-12-15`
**Author:** `Echo (Gap Fixes)`

**Change class:** correction — corrects: observed: on 15 December 2026 no stable release had been published since 1.3.2215 on 2 December, because the release tier was held for legacy-updater safety — surface: the release tier moves to patch so stable publication resumes, with the legacy-updater residual disclosed

## What changes
- `.instar/release-tier.json`: tier `hold` becomes `patch`. The reason records why the hold lifts and carries the disclosure verbatim. `setAt` and `setBy` name the lift. `scripts/resolve-release-tier.mjs` then returns `allow` for the next NEXT.md-bearing publish.
- `upgrades/next/release-hold-lifted.md`: the release note. The same disclosure is in its "What to Tell Your User" section.
- No source, script or test changes.

## Decision-point inventory
- The publish gate reads the tier. **Invariant**: unchanged code, new value. The decision to lift is the Chief's, with Identity's concurrence on the evidence.

## 1. Over-block
None added. The change removes a block.

## 2. Under-block
The residual stays. On a legacy 1.3.2215 updater that cannot start Node for the candidate's migrate subprocess, the old in-memory fallback runs and removes custom commands that share a group with an Instar command, and keeps no backup. It was reproduced (simulated) on the signed build. It is disclosed in the tier reason and the release note, with the recovery path. Untested: Windows, owner-set version fences, and a real (unsimulated) missing-Node machine.

## 3. Level-of-abstraction fit
The tier file is the publish authority. The protection itself, the deferred plain migrate, already shipped in #4681. This change only lets it reach clients.

## 4. Signal vs authority compliance
No new decision logic. The existing gate keeps its authority; the operator-level decision changes its input.

## 5. Interactions
The next publish carries everything on main at the cut, including every fix merged since 2 December.

## 6. External surfaces
Every agent that auto-updates from npm will receive a stable release again. The release note tells their owners about the residual.

## 7. Multi-machine posture
Repository file, read by the publish workflow only. Machine-local agents are affected only through the release they install.

## 8. Rollback cost
Set the tier back to `hold` in one commit. Releases already published stay published; a bad one is answered with a newer patch.

## Evidence
Throwaway agent home on a test machine, 15 December 2026, real published 1.3.2215 updater, the signed npm build of main cdc9d4bd used unmodified except for one evidence-only copy with a 45-second delay added only to the full migrator. Cases: forced error (unparseable config), forced delay, unreadable hooks file and clean control all deferred in 18-22 ms, with zero fallback and the hooks file byte-identical. The full migration controls confirmed the configuration error and the delay. A separate read confirmed access was denied for the unreadable file. Server start ran separately for the error, delay and clean cases and kept the custom group; the unreadable case had no server-start trial. Node-missing residual (simulated): the fallback ran and dropped the custom command.

## Seen before
- **Searched:** the release-tier history (#4205 set the hold, #4537 named its review date), the plain-migrate deferral (#4681), and the 13 December evidence on the pre-merge car.
- **Found:** 2 December 2026: the hold, set for this exact legacy-updater fallback; 13 December 2026: the same residual reproduced on the pre-merge candidate.
- **Differs:** this change lifts the hold on evidence from the merged, signed build, with the residual disclosed rather than closed.

## Second-pass review
**Reviewer:** Identity (non-author), concurrence on the evidence and the disclosure wording; one read of this diff for wording.
