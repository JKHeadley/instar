---
title: "A rollback restores from its local copy; a previous install under custody is left alone"
date: 2026-12-08
author: echo (Small Failures, Big Delays; CMT-3107)
review-convergence: abbreviated-internal-2026-12-08 (one independent code reviewer on the staged change)
approved: true
approved-by: "echo (agent approval under Rule 82: neither file is a CODEOWNERS path), on the Chief of Staff assignment 6119522a item 3 (agent message)"
approved-via: "The Chief of Staff recorded the defect and assigned it to Small Failures for an ordinary car; One Decision Card set the custody-record constraint (cad5764c)."
eli16-overview: rollback-keeps-previous.eli16.md
parent-principle: Structure beats Willpower
related-work-review-sha256: 034a1476bf582c5cebc6bbb66348fb8357a9884161eea47287bbb648a24beadf
---

# A rollback restores from its local copy

## Problem

`UpdateChecker.retireLeftoverPrevious()` runs first in both `applyUpdate()` and `rollback()`.
Whenever the active install has its entry file, it deletes `shadow-install.previous`. A
successful update retires that folder itself, so the folder normally survives beside a
working install only when the cleanup after a promotion was interrupted, and then it is
usually a runnable copy of exactly the version a rollback targets, the only local one. The
line steward and the crash path roll back from exactly that state, and the rollback deleted
the copy and depended on the registry to reinstall the same version. The Chief of Staff
recorded this as a trap during the Mini custody review (2026-12-08, hold 6119522a).

## Design

1. **Rollback restores from a valid local copy.** When the active install is present and
   the previous install is a runnable copy (entry file present) of the target version, the
   rollback first validates that copy with the same checks a fresh install must pass
   (`validateCandidate`: version, syntax check, CLI startup version, native module load).
   - Valid: it moves the active install aside to a `shadow-install.pending-<uuid>` name, then
     renames the copy into the active path, with no registry call. If the process stops
     between the two renames, startup recovery finds no active install and restores the
     copy, which is the target. A failed second rename moves the active install back; if
     that also fails, the active install is kept at its pending name, never deleted, and the
     result names both errors. The version rolled back from is then deleted, as the
     registry path also does. A process that stops after the second rename leaves that
     version in a `shadow-install.pending-<uuid>` folder that nothing reads; nothing sweeps
     those folders today, the same as a registry install interrupted mid-download.
   - Not valid: it falls back to the registry path (install, rebuild, validate, then retire
     the copy and promote). The copy is retired only after the reinstalled target has
     validated, so a download or validation failure leaves it in place: a copy that fails
     validation on one run (a probe timeout under load, a runtime Node change) may still be
     the only way back on the next.
   When the active install is missing, the existing restore (rename the copy into place)
   runs first, as before.
2. **Custody record, beside the folder.** A previous install is under custody while
   `<stateDir>/shadow-install.previous.custody.json` exists. The record sits beside the
   folder, never inside it: custody proofs bind the folder's full tree digest, which a file
   written inside would change. Its fields are set by the custody owner: owner, basis, lift
   condition, the folder's instar version, its tree digest and its creation time. This code
   reads only `owner` and `version`.
   - `applyUpdate()` (after its "already up to date" answer, which touches nothing),
     `installExactVersion()` (before it prepares a downgrade) and `rollback()` refuse before
     any install or file change while the record exists, with a plain message naming the
     owner and `refused: 'custody'` on the result. Every update and rollback would
     otherwise move or delete the folder.
   - The AutoUpdater treats that refusal as a hold, not a failure: it tells the user once
     per hold that updates are held on purpose, instead of "it didn't work out, I'll try
     again" on every cycle. Which hold it announced is saved with its other notification
     state, so a restart does not announce it again.
   - For a repairable version skew, the line steward checks
     `UpdateChecker.previousCustodyHeld()` after its fence, memory and repairable checks and
     waits with code `custody-hold` before it closes admission or takes a reservation, so a hold never pauses the test line and
     posts one waiting record, not one per cycle. If custody appears after that check,
     `AutoUpdater.applyExactVersion` returns reason `custody-hold`; the steward closes its
     reservation as `superseded` and waits, never charging a failed repair rung. The
     exact-version route answers that reason with 409. A restart-only repair (no version
     skew) still proceeds under custody: a restart with the active install present moves
     no install folder. If custody appears after a steward install is staged but before its
     restart commits, the boot-time rollback is refused; the steward reports
     `restart-not-committed-rollback-failed` once and leaves the staged version active.
   - The Antigravity roll-forward caller sends a hold-specific owner message for
     `custody-hold`, not its failed roll-forward alert.
   - The leftover sweep and the delete after a rollback also skip the folder while a record
     exists.
   - A record that cannot be parsed, has no version, has no folder beside it, or whose
     version differs from the folder's installed version holds all the same, and is
     reported as `UpdateChecker.previousCustody` (`custody-record-unreadable`,
     `custody-record-orphaned` or `custody-record-version-mismatch`). The record's owner
     lifts every hold by removing the record. The tree digest is not recomputed here; it stays
     the custody owner's proof.
3. **The leftover sweep runs last.** A partial leftover, or a runnable previous copy of a
   different version, is still retired, so an interrupted cleanup never blocks later
   updates. In both `applyUpdate()` and the registry path of `rollback()` the sweep runs
   after the candidate has validated and the boot wrapper's recovery is in place, directly
   before promotion, never before the download. An update or rollback that fails to
   download or validate leaves the previous install exactly as it found it. The cost is
   disk: during a download the machine briefly holds the active install, the previous one
   and the candidate.
4. **Keeps the copy after a successful update.** A successful update no longer deletes
   `shadow-install.previous`. That folder holds the install the update replaced, which is
   exactly the version `saveRollbackInfo` names as `previousVersion`, so it is the local
   rollback target. Deleting it left the rollback info naming a version with no local copy:
   after a bad update, going back needed the registry, and with the registry unreachable or
   the new version crashing there was no local way back. Now a rollback after a bad update
   takes the local path of item 1 with no download. The next update replaces the kept copy
   in the sweep of item 3, directly before promotion, once its candidate has validated: at
   that point the active install is about to become the new previous install and the
   rollback info is rewritten to name it, so promotion is never refused with "Previous
   install backup still exists". An update that fails to download or validate keeps the
   copy, because the sweep never runs before validation. The sweep has no separate rule
   for the rollback target: its only callers run it directly before promotion, where the
   folder is always about to be replaced, so such a rule would either refuse every second
   update or never apply. The cost is disk: one extra install folder (the previous version)
   stays on every machine that has updated, where before it existed only briefly.
   The startup restores (supervisor, boot wrappers, shadow-restore helper) only use the
   folder when the active install is missing, so keeping it changes nothing at startup.

## Other code that moves the folder

These rename `shadow-install.previous` into the active path when the active install is
missing, without reading a custody record. None of them deletes it. Each would leave a
custody record beside an empty path, after which the refusals above still hold and the
mismatch is reported:
- `src/lifeline/ServerSupervisor.ts` `spawnServer`;
- the bash boot wrapper written by `src/commands/setup.ts` (only when the copy has its entry file);
- the cjs boot wrapper written by `src/commands/setup.ts`.
Restoring a missing active install takes precedence there by design: without it the agent
does not start. A custody owner who must keep the folder at the plain path keeps the active
install present, or moves the copy out of the plain path as the transition route does.

## Where this meets the transition spec

The transition route moves a kept copy out of the plain path with a no-replace rename to
`shadow-install.retained-<version>-<transitionId>`, which none of this code touches, the
same as `shadow-install.held-*`. The custody record covers the case where the copy must
stay at the plain path.

## Tests

tests/unit/UpdateChecker.test.ts:
- a rollback with a valid local copy of its target succeeds with no registry call, leaves no pending folder, and clears the rollback record;
- a rollback whose local copy fails validation reinstalls from the registry and succeeds;
- a rollback with a runnable previous copy of another version still retires it and succeeds;
- a rollback with a custody record refuses and changes nothing;
- an update with a custody record refuses before any registry call, and reports a version mismatch;
- an update with no active install does not move a folder under custody;
- a custody refusal carries `refused: 'custody'`, and an up-to-date check still answers success;
- an exact-version install refuses under custody before preparing the downgrade;
- a record with no folder still holds and is reported as orphaned;
- a failed swap that cannot move the current install back keeps it and names both errors;
- tests/unit/AutoUpdater-custody-hold.test.ts: a hold is announced once across cycles and across a restart, never as a failed update; an exact-version install reports custody-hold; a later ordinary failure is still announced as one;
- tests/unit/line-steward-peer.test.ts: a custody hold waits before pausing or reserving across spacing windows, with one waiting record; a restart-only repair still proceeds under custody; custody arriving after the check closes the reservation as superseded;
- previousCustodyHeld reads the record beside the folder;
- an unreadable custody record holds the folder and is reported;
- a matching custody record holds the folder with no report;
- a rollback whose local copy of its target fails validation keeps that copy when the registry is down;
- a rollback retires that copy only after a registry reinstall of the target has validated (the copy is still present when the install runs);
- an update that cannot download keeps a runnable leftover backup;
- an update whose candidate validates replaces a runnable backup of another version and lands, and the install it replaced becomes the backup;
- a successful update keeps the install it replaced, and the rollback info names its version; a rollback then restores it with the registry install failing and no registry call;
- a second successful update replaces the kept copy with the install it replaced and lands (not refused);
- the next update whose candidate fails validation keeps the rollback copy;
- tests/integration/development-artifact-update.test.ts: after a successful development-artifact update the previous folder holds the version the rollback info names;
- the existing cases (no entry file kept, missing active install restored, a leftover does not block a rollback) are unchanged; the partial-leftover case now also checks that the replaced install is the new backup.

## Rollout

Ships with the next update on every machine. No config, migration or state change; no
machine has a custody record until a custody owner writes one.

## Related work

```related-work-json
{
  "observedAt": "2026-12-08T13:55:06Z",
  "paths": [
    "src/core/UpdateChecker.ts"
  ],
  "keywords": [
    "retireLeftoverPrevious",
    "shadow-install.previous"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "The Chief of Staff's hold 6119522a assigns this defect to Small Failures; One Decision Card owns the transition spec and set the custody-record constraint (cad5764c).",
      "locator": "evidence:agent-message-6119522a",
      "matches": [],
      "matchCount": 0
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "git grep of docs/specs and specs for retireLeftoverPrevious and shadow-install.previous at 2026-12-08T13:55:06Z returned no spec; the transition spec lives with One Decision Card outside the repo and is being aligned to this record name.",
      "locator": "repo:docs/specs",
      "matches": [],
      "matchCount": 0
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check on src/core/UpdateChecker.ts with keyword retireLeftoverPrevious at 2026-12-08T13:55:06Z listed no open pull request; gh pr list search for UpdateChecker returned none.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matches": [],
      "matchCount": 0
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "The same claim-check run listed no merged pull request in its default lookback touching the sweep.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matches": [],
      "matchCount": 0
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Read through the assigning agent messages, not GET /projects.",
      "evidence": "Assignment 6119522a, item 3.",
      "locator": "evidence:agent-message-6119522a",
      "matches": [],
      "matchCount": 0
    }
  }
}
```
