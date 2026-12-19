# Side-Effects Review — Group: republish the 1.3.2260 changes

**Version / slug:** `group-release-republish-2260`

**Change class:** no-behaviour-change — release note only: one upgrades/next fragment so a new release is cut from a verifiable build; no source, test or config change

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Release note that republishes the 1.3.2260 changes (Chief 2d23f8df) | release-republish-2260.md | rn3 on 9bd27506 GREEN-FOCUSED, 07:46:06 to 08:01:28 PT (Turns b953cc9c, receipt scr-rn3-3fd042ff): unit 58 files, 15121 passed and 1 pending of 15122; integration 6 files, 134/134; e2e 4 files, 19/19; owed to the full run: unit 4745, integration 1132, e2e 792 |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main 9bd27506 (release v1.3.2260), its only parent.

## Self-action
none: a release note runs nothing

## Signal vs authority
No authority added.

## Multi-machine posture
No runtime state; the release installs by the normal path.

## Rollback cost
None: a note.

## Seen before

- **Searched:** upgrades/ for notes that republish an earlier release
- **Found:** none
- **Differs:** not applicable

## Second-pass review

**Reviewer:** Ladder Operations (one non-author review), 19 Dec 2026: two wording edits to the note (f12b9377), applied in b775d9fe; PASS (11d71224).
