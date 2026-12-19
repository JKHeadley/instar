# Side-Effects Review — Group: Recognizing a Specific Cache Folder

**Version / slug:** `group-guard-delete-targets-in-handoff-text`

**Change class:** correction — corrects: observed: on 15 Dec 2026 the dangerous-command guard refused an exact delete of one cache folder under the home folder (3.19 GB, on a disk below its admission line) as a whole-disk delete, because awk ran in a later, separate command on the same line — surface: the shipped dangerous-command guard (template, init and the always-overwrite migrator, through the shared anchor check)

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The guard distinguishes one exact cache folder from a whole drive when a reporting command follows. | guard-delete-targets-in-handoff-text.md | gv5walk on 0d16ca4d passed the unit, integration and end-to-end checks and the type check. |

The accompanying integration fixture distinguishes ordinary files from private keys inside a private temporary home. It restores the test process mask in a finally block before starting the route server. All original checks remain in place.

## Decision points

- **Base:** The Mini screened 0d16ca4d, tree 775da808, on 7ebf6d92. This addition changes only this record.
- **Before READY:** Unchanged main failed five of seven walk checks under the same launcher. The replacement passed with the walk included and all 361 end-to-end checks passing. Turns reported no deferral and a successful type check at 18:44:16 Pacific on 2026-12-18 in d5dd9c24. The receipt is scr-gv5walk-0d16ca4d/receipt.json.

## Self-action

unbounded-self-action: none. The guard evaluates the supplied command once. No new retries, timers or automatic actions are introduced.

## Signal vs authority

The guard still refuses whole-drive and home deletions. Only the leading literal target receives the narrower classification described in the member record. The remaining command text keeps its existing checks. The fixture affects only the test process.

## Multi-machine posture

Each installation receives the same guard logic through the template and the shared anchor used by initialization and updates. The test changes no installed permissions.

## Rollback cost

Revert the group and refresh installed hooks through the ordinary update path. The earlier false refusals and the walk's sensitivity to the launcher mask would return.

## Seen before

- **Searched:** The member review of the guard's earlier handling of trailing cleanup commands and the Mini control receipt scr-ctl7eb-543e271e.
- **Found:** On 2026-12-15 a cleanup of one folder was refused when a reporting command followed. On 2026-12-18 the Mini control classified ordinary files as potential keys.
- **Differs:** The guard now checks the leading exact target separately. The test creates distinguishable file modes inside a private directory.

## Second-pass review

**Reviewer:** Identity and Security Levels independently reviewed the guard written by Small Failures and concurred in 18dfec94. Small Failures independently reviewed the fixture written by Identity and Security Levels and concurred on 2026-12-18 in 9f3f68b9 on patch 26bf43b2. Operations reviewed the screen inputs in 7d19dad6.
