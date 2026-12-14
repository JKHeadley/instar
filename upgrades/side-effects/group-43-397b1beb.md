# Side-Effects Review — Group 43 composition (two changes on 397b1beb)

**Version / slug:** `group-43-397b1beb`

**Change class:** correction — corrects: observed: Group 43 publishes two separately reviewed changes on car 2, after group 42's landing, and the publisher needs one group record and one trace that covers every changed src and test file — surface: the combined tree's records only; no code of its own

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Disk Steward removes interrupted update leftovers; repeated failed installs raise one alert (#4163 part B) | 4163b-update-leftovers.md | Mini run on group 42 plus car 2 (first version); its one revision (21:22: the alert says the failure in plain words and carries no installer output) re-ran its two unit files with the type check and lint on this tree |
| The bundle test's full-size case prints per-call helper times and caps launches at 32 (measurement only) | bundle-case-timing.md | the combined Mini run on this tree |

Each member's own record carries its review, change class, rollback and self-action declaration.

## Decision points
- **Joined by re-application:** #4163 part B was built on main 7f8719d7; its files are not touched by car 1, group 41b, group 42 or car 2, so it applies without conflict. The timing change is one test file on main 7f8719d7, unchanged since.
- **Re-run on the new base:** every member's own test files plus every test file that imports a changed module directly (one hop, static, dynamic and type imports), 36 files, are re-run together on this code on the Mini, with the type check on the exact head. The full-size case took about one second there. The timing change's line prints: a run of job-portable-bundle.test.ts alone on the same code, with console output kept, printed a case time of 1018 ms and 16 helper launches of 23 to 26 ms each (16 measured, where the member record's estimate from the code was about 18; the cap of 32 is twice the measured count). The group run's reports do not keep console output, so the line is not in them; the restore revision is a change separate from this group. Earlier runs on other trees (#4163 part B's first version; its revision's two updater unit files; the bundle file alongside the restore revision) are not counted as this run.
- **Left out:** the portable restore revision: two cases of its own test failed in a group screen because the test counted the source side's two reads made by its setup before the import (its author's reading of the code, 13 Dec 21:26; no source change indicated); it goes separately from this group; the owner-dialog fix, parked to 14 Dec; the two test splits join only with a favourable matched comparison.

## Interaction between members
#4163 part B touches the updater and Disk Steward; the timing change touches one test file of portable job import. They share no file and no state.

## Self-action
unbounded-self-action: carried by each member record.

## Signal vs authority
Carried by each member record.

## Multi-machine posture
Same on every machine.

## Rollback cost
Revert the commit; each member also reverts alone.

## Seen before

Searched: group composition trace | combined tree side-effects (records on main, 2026-12-13)
Found: 2026-12-13, group-42 (three members) and group-41b (five), the same shape
Differs: the slot after car 2, two members after the restore revision failed its own test, filled from builders' closest-to-ready changes (Chief, 21:01).

## Second-pass review

**Reviewer:** ODC (one-decision-card; wrote neither), 13 Dec 2026 21:11 PT, CONCUR on #4163B restored 21:23 on its revision (read on b3a139fb): CONCUR on both. (1) #4163B: AutoUpdater counts failed installs in a row (custody refusals excluded, a success resets, the count is persisted and range-checked on load) and raises one attention item at exactly the third; the alert carries no installer output; the reason stays in the update status and log; a failed alert is logged, never thrown. The new update-leftovers Disk Steward category removes only folders named exactly as the updater names its interrupted candidates (a fixed prefix plus a random id), plain and directly in the state folder, untouched for 6 hours, only while the active shadow-install exists, and re-checks the process list (unreadable = busy) and the folder before each removal; the console's own update folders never match. (3) Bundle timing: measurement only as ruled 21:05:50: the shared 300 s budget is unchanged; it adds the per-call helper times and case wall time to the assertion messages and a console line, and a 32-launch cap (refused by name as ELAUNCHCAP). The journal-failure check is equivalent to the old toThrow (message contains journal-failure; no throw fails). Guard (b): no for both.
