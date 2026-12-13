# Side-Effects Review — Group 24 composition (five changes on 046f9f7a)

**Version / slug:** `group-24-046f9f7a`

**Change class:** correction — corrects: observed: Group 24 joins five separately reviewed changes (the planned Group 24 pair and the three Group 25 members, Chief 09:44) into one publish on 046f9f7a, and the publisher needs one trace that covers every changed src, test and script file of the combined tree — surface: the combined tree only, each member keeps its own record

## What this composition holds

| Member | Record | Review |
|---|---|---|
| The Telegram format test repeats a recovery pass only when a pass skipped the held reply untouched (flaky-test fix) | adapter-format-recovery-pass-retry.md | its own record |
| Census of unlanded work (documentation only, no record of its own) | docs/audits/unlanded-work-census-2026-12-13.md | its own review |
| The detector health test uses the test-only canary start wait instead of the 60 s production floor (62.4 s to 8.1 s measured) | detector-health-short-canary-start.md | Increasing Throughput |
| Tests for the pre-push smoke direct selection and failed-file retry (#3957 coverage) | pre-push-direct-tests.md | Project Momentum (Codex), independent of the rebuild author |
| Unit test: failure evidence withholds text when the credential scrubber throws (#3739 item 3) | local-verify-failure-evidence-scrub-fault.md | Project Momentum (Codex), independent of the rebuild author |

## Decision points
- **No shared file:** the five members change disjoint paths (21 before group records), each byte-equal to its reviewed member; the Group 24 pair was screened in union 968 and the combined five-member screen is named in the commit message.
- **Screened as composed:** the union screen on this exact tree is named in the commit message.

## Self-action
unbounded-self-action: n/a. Every member is a test or documentation: the adapter fix is a bounded retry inside one test; the detector-health test only shortens a test-only start wait; the pre-push tests run the hook against synthetic commands in a temp fixture; the scrub-fault test runs in memory with a spy restored in finally; the census is documentation only. None adds a self-triggered action.

## Signal vs authority
No change beyond the members' own records.

## Multi-machine posture
As each member's record states.

## Rollback cost
Revert the combined commit; the five members share no file.

## Seen before

Searched: group composition trace | combined tree side-effects (traces on main, 2026-12-13)
Found: group-22 and group-23 (2026-12-13), the same shape
Differs: four test-only changes and one documentation file.

## Second-pass review

**Reviewer:** One Decision Card, an independent session, 13 Dec 09:45 PT: composition CONCUR on Group 24 with the three Group 25 members: G24 (4 paths on 84c49027: adapter test and records; census docs/audits file) and G25 (union 224c5f92 on 84c49027: 16 paths, three tests, two specs, three release notes, three side-effects records, five traces) share no file; all are tests, docs or records, with no src or script change. Each member keeps its own non-author review, listed in the table.
