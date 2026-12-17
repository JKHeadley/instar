# Side-Effects Review — Group: a test teardown waits for the server's route-start record to settle, and recovery tests record selected setup and cleanup steps as timing metadata

**Version / slug:** `group-self-violation-teardown-recovery-part-timing`

**Change class:** correction — corrects: observed: PR #4739 run 933deec0 on head 4b9b1a92 over 64311b97 (16 Dec 2026), integration-1: tests/integration/self-violation-signal.test.ts "GATED: feature fully OFF → /corrections 503 and message still delivers" failed with ENOTEMPTY, rmdir of the test folder's .instar/state, during teardown; in Local Verify runs 933deec0 and e3144a79 (16 Dec 2026), the four recovery-installation integration files took the top four integration timings, and most of their setup time lay outside the measured slot work, with no field to say where — surface: one integration test teardown and one route-start record unit test; test timing metadata in four integration tests and their shared helper

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The self-violation-signal integration test stops its server and waits for the route-start record to settle before removing its folder, and a new unit case covers close() leaving idle() pending | self-violation-teardown-settles.md | the group screen nxTr-fcw1-20261214 on release 238e13b2 (head 7e56a335, tree 4f9a7bbb): GREEN, 0 failed in unit, integration and e2e, manifest 111/10/3 all matched including both release checks, tsc2 PASS |
| The four recovery-installation integration tests record selected steps as diagnostic timing metadata: the installed copy in setup, update copies in test bodies, enrollment prepare, and cleanup after body timing; the metadata grants no authority | recovery-setup-part-timing.md | the group screen nxTr-fcw1-20261214 on release 238e13b2 (head 7e56a335, tree 4f9a7bbb): GREEN, 0 failed in unit, integration and e2e, manifest 111/10/3 all matched including both release checks, tsc2 PASS |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** on release v1.3.2224, commit 238e13b2, which adds only the version, lockfile and release-note changes on top of the landed #4741 (80753d62, tree 5a3075a5); this group was screened on #4741's tested head 08a1ac10 (nxT-fcw1-20261214, GREEN), its patch is identical on the release; it was screened again on the release itself (nxTr-fcw1-20261214, GREEN, tsc2 PASS)
- **Records edit:** the only change to member content is in the timing member record: its Seen before Found line gained the two landing dates from main history, at the Chief's direction, so the group meets the Seen before check
- **Split:** the guard member of the earlier three-member group follows the next group separately, so this group holds only the two test-only members
- **Reviewers:** teardown: Increasing Throughput (non-author, CONCUR on 4bfc73bf); timing: Increasing Throughput (non-author, CONCUR on edd327c0, its note on error identity applied after, in bea52ac1, which Jobs and Projects reviewed); the composition: Jobs and Projects, independent non-author, static review

## Self-action
unbounded-self-action: none; none added: both members change test files only

## Signal vs authority
Neither member adds decision authority. Timing adds a diagnostic signal only.

## Multi-machine posture
None: both members change test files only, with no effect on any machine's running agent.

## Rollback cost
Revert the commit: the two test members return to their previous teardown and timing. No state, config or stored data changes.

## Seen before

- **Searched:** the two member records: the self-violation-signal failure records and the phaseTiming and slot timing helpers
- **Found:** the teardown failure seen once, run 933deec0 on 16 Dec 2026; phaseTiming (added 2026-12-11 in e94cc787) and slotTiming (added 2026-12-13 in 12db18a4), with nothing splitting the rest of setup or cleanup
- **Differs:** the teardown now waits for the route-start record to settle before removal; selected setup, body and cleanup steps are recorded as named parts

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author — CONCUR on the static T composition 4f9a7bbb on release 238e13b2, draft 60db9117. The complete 14-path patch is byte-identical to fe312248 on 08a1ac10, with stable patch ID 6bf27719. I ran no tests.
