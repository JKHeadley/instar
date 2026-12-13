# Side-Effects Review — Group 23 composition (three changes stacked on Group 22's head 3eb03b1a)

**Version / slug:** `group-23-3eb03b1a`

**Change class:** correction — corrects: observed: Group 23 joins three separately reviewed changes into one publish stacked on Group 22's unlanded head 3eb03b1a, and the publisher needs one trace that covers every changed src, test and script file of both groups against main 3113d625 — surface: the combined tree only, each member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| Tests and an agent note for the landed local verify failure diagnostics | local-verify-failure-diagnostics-coverage.md | its own record |
| The Slack permission pipeline test answers the Slack users.info lookup locally instead of calling slack.com with a fake token | slack-pipeline-local-api-edge.md | its own record |
| Audit of local against hosted test selection (documentation only, no record of its own) | docs/audits/local-ci-test-parity-2026-12-13.md | One Decision Card, documentation review |

## Decision points
- **No shared file:** the three members change disjoint paths (each added path byte-equal to its screened member in union screen 960).
- **Stacked at depth one (stacking trial, Chief 08:13 ruling):** this group sits on Group 22's unlanded head 3eb03b1a, which sits on main. The trace covers both groups' src, test and script paths against main and carries both groups' self-action reasons. No member touches a Group 22 path.
- **Screened as composed:** the union screen on this exact tree is named in the commit message.

## Self-action
unbounded-self-action: n/a. Parent Group 22: the fold-call change is test harness only with no self-triggered action, and discovery timing emits one local timing line per invocation and triggers no retry or additional test run. This group: the Slack change adds no action, and the parity audit (docs/audits/local-ci-test-parity-2026-12-13.md, read by tests) is documentation only and adds no action; the diagnostics coverage is tests and instruction text only, and its fixture starts only its own one-shot node children in a temporary folder.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit; the three members share no file.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: group-22 (2026-12-13), its parent
Differs: the first stacked child to run under the trial, with three disjoint members.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, 13 Dec 08:21 PT: composition CONCUR on the split: Group 23 = #3739 coverage + Slack test stub + parity audit, 15 paths on top of Group 22's code tree 09dabd69, none shared with Group 22; the union is screen 960's tree 07ee8a83, and 960 green covers the stacked child. Since that read one records-only change: the Slack member's side-effects record Evidence line now states the Laptop pair 940/941 showed no saving, with its trace re-digested; no src, test or script path changed.
