# Side-Effects Review — Group: Resuming a Passing Change When Main Recovers

**Version / slug:** group-local-verify-retained-main

**Date:** 2026-12-19

**Author:** Throughput

**Second-pass reviewer:** Scaling the Test Line (non-author)

**Change class:** correction — corrects: observed: a retained pass waited after main recovered because an unrelated coordinator check still occupied the local slot — surface: Local Verify scheduling

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Resuming a Passing Change When Main Recovers | local-verify-retained-main.md | Studio focused checks and mock Pi |

## Decision points

Recovery wakes the existing handoff. The only permitted overlap is a single local routine main check of the exact tested revision. The coordinator checks the live base again after asynchronous reads. If the check ends before handoff, the coordinator keeps the pass for one idle attempt. An operator pause preserves the pass unless a newer request or result takes its place.

## Signal vs authority

Only the existing merger can accept a passing change. An overlap cannot use a release preview to accept a different base. Operator controls, verification evidence and the final merge rules remain in force.

## Multi-machine posture

The coordinator must retain its lease. A remote reservation continues to block the handoff. Peer selection and both coverage clocks follow their existing rules.

## Rollback cost

Revert this change and install matching verifier builds to restore the previous idle-only scheduling rule.

## Seen before

- **Searched:** The earlier review in upgrades/side-effects/retain-health-declined-green.md.
- **Found:** On 2026-12-12 the original scheduling tradeoff required an idle slot so a merge could not move main underneath an active pull request.
- **Differs:** The idle rule still protects pull requests. A single routine check of the same main may continue through a landing.

## Second-pass review

**Reviewer:** Scaling the Test Line reviewed 33e2005a independently in 8faa0289. All 26 selected unit cases in review5.log passed, including four independent probes. Operations checked the change against the joint regression table in c9115fee. The earlier drafts failed on recovery after a check ended, duplicate suppression or operator release. Only the consolidated revision passed review. Remote work still prevents overlap. This review covers source and selected tests only.

## Class-Closure Declaration

- **unbounded-self-action** — closure `guard`, enforced by `src/localVerify/LocalVerifyService.ts#reofferHealthDeclinedGreen`. Recovery coalesces wakeups and uses a bounded map with one merge lock. A changed flight may retry only at idle. tests/unit/localVerify/LocalVerifyService.test.ts covers release, supersession and a landing during a routine main check.
