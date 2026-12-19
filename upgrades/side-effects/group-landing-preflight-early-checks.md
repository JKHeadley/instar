# Side-Effects Review — Group: the landing report checks two main-only rules on the trial merge and says who can land the PR

**Version / slug:** `group-landing-preflight-early-checks`

**Change class:** capability — ladder: not applicable: repository-only preflight checks run on demand and add no deployed service behavior

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The landing report judges the Stage-B certified code check and the fixed-wait ratchet on the trial merge with current main, refusing only a proven mismatch and reporting COULD NOT RUN for an unreadable input; the shared counting and fingerprint code moves into scripts/lib; an advisory row names who can land the PR after a green full run, reading no commits | landing-preflight-merged-tree-and-ownership.md | five unit files (landing-preflight-merged-tree, stage-b-evidence-code-binding, test-fixed-wait-ratchet, landing-preflight, landing-ownership) plus the type check, on the Mini focused route |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** composed on main 171098bb (release 1.3.2229).
- **Before READY:** the Mini focused route ran the combined tree d55ff98f (before these records and the SafeFsExecutor test cleanup): 5 files, 83 of 83, none pending or failed, type check rc 0. The merged-tree part alone ran 71 of 71 on 339ebaaf. The final tree with these records and the test cleanup change is screened again before publication.

## Self-action
unbounded-self-action: none; none added: the report reads git and GitHub and prints rows; it writes nothing to the working copy or to GitHub.

## Signal vs authority
No authority added: two rows repeat a full-run decision earlier, and the ownership row is advice that grants nothing.

## Multi-machine posture
Machine-local by design: a repository script run where the checkout is.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the landing-preflight and squash-audit records
- **Found:** 13 Dec 2026, the squash-audit preflight warned about audit inputs on the merged result
- **Differs:** this judges two rules on the merged result and names the landing route

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. CONCUR on each part and on the combination (integration delta, spec wording, executable mode, repin to 171098bb), by static review. Operations ordered the combination and the single screen.
