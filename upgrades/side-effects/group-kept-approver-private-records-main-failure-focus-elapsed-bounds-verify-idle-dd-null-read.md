# Side-Effects Review — Group: a kept approver may take the first device acceptance, generated records keep private sources out, a failing change on a verified main checks its failed files first, elapsed-time test bounds use their real limit, restart advice reports an uncertain test status, and a dd read to /dev/null under a wrapper is allowed

**Version / slug:** `group-kept-approver-private-records-main-failure-focus-elapsed-bounds-verify-idle-dd-null-read`

**Change class:** correction — corrects: observed: six separate faults seen between 6 and 15 Dec 2026, each named with its evidence in its own record — surface: device approval acceptance, generated records and the pre-commit hook, the local verification queue and main health, six elapsed-time test bounds, session restart advice, and the dangerous-command guard

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A kept approver device may take the first device acceptance, so app approvals can be turned on when every paired device was paired remotely | kept-approver-first-acceptance.md | the six members in one union screen on the Mini on main, with every member author-check manifest (the standing static list inside), the importers of the changed source files, every test that fakes child_process, every test that names the dangerous-command guard or a hook template, and the update-path test set |
| Generated records keep private conversation identifiers, excerpts and signed private view links out of tracked files | public-attribution-privacy.md | the six members in one union screen on the Mini on main, with every member author-check manifest (the standing static list inside), the importers of the changed source files, every test that fakes child_process, every test that names the dangerous-command guard or a hook template, and the update-path test set |
| On an unchanged verified main a failing change has its failed files checked first instead of a full run, and the journal no longer reports a head change; its composition correction (91806971) keeps queued and running failed-file diagnostics from counting as a full main run for the release check now on main | main-failure-focus.md | the six members in one union screen on the Mini on main, with every member author-check manifest (the standing static list inside), the importers of the changed source files, every test that fakes child_process, every test that names the dangerous-command guard or a hook template, and the update-path test set |
| The six riskiest elapsed-time test bounds are written as their real limit plus one shared margin | elapsed-bounds-real-limit-plus-margin.md | the six members in one union screen on the Mini on main, with every member author-check manifest (the standing static list inside), the importers of the changed source files, every test that fakes child_process, every test that names the dangerous-command guard or a hook template, and the update-path test set |
| Session restart advice reports an uncertain local test status when a dangling link occupies the run record name, instead of reporting idle | verify-idle-advice.md | the six members in one union screen on the Mini on main, with every member author-check manifest (the standing static list inside), the importers of the changed source files, every test that fakes child_process, every test that names the dangerous-command guard or a hook template, and the update-path test set |
| A dd read into /dev/null under a known pass-through wrapper is no longer refused by the command guard as catastrophic | dd-guard-null-read-under-wrapper.md | the six members in one union screen on the Mini on main, with every member author-check manifest (the standing static list inside), the importers of the changed source files, every test that fakes child_process, every test that names the dangerous-command guard or a hook template, and the update-path test set |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** on main after revised group E landed; the release version commit fix moved to group E so it ships one release earlier and the dd guard change moved here (Chief decision, 16 Dec 2026); the main check range is applied with its own base cdc9d4bd
- **Composition correction:** the release fix author found, through the non-author composition review, that a queued or running failed-file diagnostic could supply a full parent verdict; the correction (91806971) rides with the failed-files member because it needs that member. Jobs and Projects also reviewed the combined changes on 2026-12-15: a queued or running failed-file diagnostic cannot supply a full parent verdict, four regression cases cover both states with a current or overdue independent baseline, and a diagnostic still waiting when the verified head changes can require a full check at dispatch. This note is kept here instead of in the release member record, which landed with group E
- **Before READY:** the six members in one union screen on the Mini on main, with every member author-check manifest (the standing static list inside), the importers of the changed source files, every test that fakes child_process, every test that names the dangerous-command guard or a hook template, and the update-path test set

## Self-action
unbounded-self-action: none; none added: the approval change only widens which existing device may accept first, the privacy change only removes text from generated records, the verification change reorders existing checks, the test bounds change only tests, the restart advice only changes a reported status, and the guard only allows one more read-only shape.

## Signal vs authority
No authority added: device acceptance still needs the owner tap on a kept device, the privacy change narrows what is written, the verification queue keeps its existing gate and merge rules and a failed-file diagnostic never stands in for a full main run, the tests assert the same limits, the restart advice is a report, and the guard keeps its authority and classifies one shape correctly.

## Multi-machine posture
Each machine gets the changes with its next update. Device acceptance and restart advice act on this machine; the verification queue change runs where the line runs; the privacy change applies to records each machine writes; the guard template is rewritten on update as built-in hooks always are.

## Rollback cost
Revert the commit: the first device acceptance again needs a locally paired device, generated records can again carry private identifiers, a failing change on a verified main again costs a full run, the six bounds return to their old values, restart advice again reports idle for a dangling record, and the guard again refuses the dd read under a wrapper. Landing needs no restart; installing needs the normal restart.

## Seen before

- **Searched:** each member record, the device acceptance path, the attribution writers and pre-commit hook, the local verification queue and main health, the elapsed-time assertions in the suite, the restart advice and both dangerous-command guard copies, plus the main history of the touched files
- **Found:** 6 to 15 Dec 2026: no way to turn on app approvals with only remote devices, private identifiers in generated records, an extra full run on a verified base, a rerun failed on a bound equal to its limit, idle reported for a dangling run record, and a Disk Steward probe refused as catastrophic
- **Differs:** each member closes the one gap its record names, and no member changes another member's behaviour

## Second-pass review

**Reviewer:** Jobs and Projects (non-author of all six), 15 Dec 2026: CONCUR on the six-member composition on the group E head with the composition correction 1f912a35; both release coverage checks now exclude queued and running diagnostics, the four regression cases distinguish a current baseline from a due full verification, and the staged link check and attribution guidance are consistent. Carried to the revised composition 4af40be7 (tree 9b0a5c7f) on the revised group E tree 38dc973d, 16 Dec 2026, non-author of all seven F8 commits: CONCUR after replaying all 13 member merges against their specified bases with every intermediate tree matching and the previous split producing the same final tree; 91806971 applies cleanly over the release logic once dca14afc supplies mainFailureFiles, and the dd guard wrapper cases change only the allowed and refused lists, separate from the FIFO timing change in 00b030aa; importers checked including init, migration and the three guard suites.
