# Side-Effects Review — Group 41b composition (five changes on car 1, 2d69c5b7)

**Version / slug:** `group-41b-2d69c5b7`

**Change class:** correction — corrects: observed: Group 41b publishes five separately reviewed changes on car 1 (#4693; its squash carries tree 94c45d78), after group 40's B38 landing, group 41 without the portable restore fix, and the publisher needs one group record and one trace that covers every changed src and test file — surface: the combined tree only, each member keeps its own record

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A local send to a session address nobody holds answers 502 and suggests the full session names (B11) | local-session-address-refusals.md | Studio GREEN 18:38 (receipt studio-b11b, tree 33f31c99) |
| A report that mentions a time is no longer filed as an order (B14) | report-not-filed-as-order.md | Studio GREEN 18:19 (9/9) |
| A refused retry-history restore names the failed check (B16) | local-verify-restore-refusal-cause.md | Studio GREEN 18:29 |
| An unavailable verification peer's status says why (ACT-2743) | peer-status-refusal-detail.md | Studio GREEN 18:22 |
| The dark-gate golden check is keyed by config path, not line number (B49) | dark-gate-golden-by-path.md | Laptop 1060 GREEN |

Each member's own record carries its review, change class, rollback and self-action declaration.

## Decision points
- **Joined by merge:** the five were built on five bases (87920aa4, 5c5faa02, 60deea50, group 38's 95520034, a53561a3) and joined by three-way merges without conflict into group 41 (c0b2d89c on main 0d5e1dc5); 41b is that tree with the portable restore fix's two source files set back to main's, and its test, records and trace removed. The restore fix was taken out because #4692's full run failed job-portable-bundle.test.ts on the fast machine: the fix adds one helper launch before every forward write, on that case's one shared 300 s helper budget (its author's reading, 13 Dec 19:59). It returns reworked as its own car.
- **Re-run on the new base:** built on main 0d5e1dc5 and re-parented onto car 1 (2d69c5b7). On this tree the members' own test files were re-run on the Mini and passed, the passkey fixture passed on the Studio, and the type check runs on the exact head. The one-hop importer list (716 files) was still running on the Mini at publish: the Chief published at car 1's merge because the fast machine would otherwise sit idle for about 28 minutes, and main is guarded by the fast machine's own full run (Chief's exception, 13 Dec 20:23). If that list goes red after publish, it is reported at once and read against the fast machine's run.
- **Screened as composed:** the screens and the landing type check are named in the PR body; the gate checks both. A member whose screen is not GREEN by the cut drops, and this record is rebuilt on the rest.

## Interaction between members
None found: B14 changes order capture, B16 and ACT-2743 two separate Local Verify refusal messages, B49 one unit test, and B11 local send refusals; no member reads state another writes.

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
Found: 2026-12-13, group-33 (four members) and group-34 (two), the same shape
Differs: group 41 (#4692) without the portable restore fix, built on main 0d5e1dc5 and placed on car 1's landing.

## Second-pass review

**Reviewer:** One Decision Card (non-author of every member), 13 Dec 2026 20:01 PT: CONCUR on group 41b, five members on main 0d5e1dc5 (draft record tree aa249021): group 41 without the portable restore fix. B14, B16, ACT-2743 and B49 as read at 18:38, B11 as read at 19:15, each member's code unchanged since (checked now: against group 41's c0b2d89c only JobPortableFs.ts, JobPortableSync.ts and job-portable-restore.test.ts differ, and those equal main; the five screened changes replay onto main exactly). Every member's own test files plus every test file that imports a changed module directly are re-run on this tree before publish, with type check and lint.
