# Side-Effects Review — Resuming a Passing Change When Main Recovers

**Version / slug:** local-verify-retained-main

**Date:** 2026-12-19

**Author:** Throughput

**Second-pass reviewer:** Scaling the Test Line (non-author)

**Change class:** correction — corrects: observed: a retained pass waited after main recovered because an unrelated coordinator check still occupied the local slot — surface: Local Verify scheduling

## Summary of the change

When the main branch recovers, Local Verify can offer a passing change for merge while a routine check of that same revision continues.

## 1. Over-block

Operators see a user-visible change in timing. A waiting pull request can merge before the current main check finishes. If the check then fails, the existing main health policy still applies. A new revision still requires verification.

## 2. Under-block

An unrelated peer reservation, a repair or another handoff can still delay this pass. A restart clears in-memory retained passes. A later watcher can rediscover a passing record.

## 3. Level-of-abstraction fit

Recovery wakes the existing handoff. The only permitted overlap is a single local routine main check of the exact tested revision. The coordinator checks the live base again after asynchronous reads. If the check ends before handoff, the coordinator keeps the pass for one idle attempt. An operator pause preserves the pass unless a newer request or result takes its place.

## 4. Signal vs authority compliance

Only the existing merger can accept a passing change. An overlap cannot use a release preview to accept a different base. Operator controls, verification evidence and the final merge rules remain in force.

## 4b. Judgment-point check (Judgment Within Floors standard)

Existing operator holds and repair checks remain in force. No timeout bypasses a hold.

## 5. Interactions

The coordinator must retain its lease. A remote reservation continues to block the handoff. Peer selection and both coverage clocks follow their existing rules.

## 6. External surfaces

No new setting, endpoint, status or notification.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Operators see a user-visible change in timing. A waiting pull request can merge before the current main check finishes. If the check then fails, the existing main health policy still applies. A new revision still requires verification.

## 7. Multi-machine posture (Cross-Machine Coherence)

The coordinator must retain its lease. A remote reservation continues to block the handoff. Peer selection and both coverage clocks follow their existing rules.

## 8. Rollback cost

Revert this change and install matching verifier builds to restore the previous idle-only scheduling rule.

## Migration parity

No saved settings, operator commands, guide sections or endpoints change.

## Unverified, stated plainly

The private TypeScript build and 26 selected unit, HTTP and lifecycle cases passed across three files. The tests cover an operator hold during the last read, its release, a newer request, lease turnover and a landing that leaves both clocks owing the successor. Combined screening, mock Pi and full verification require separate evidence.

## Seen before

- **Searched:** The earlier review in upgrades/side-effects/retain-health-declined-green.md.
- **Found:** On 2026-12-12 the original scheduling tradeoff required an idle slot so a merge could not move main underneath an active pull request.
- **Differs:** The idle rule still protects pull requests. A single routine check of the same main may continue through a landing.

## Second-pass review

**Reviewer:** Scaling the Test Line reviewed 33e2005a independently in 8faa0289. All 26 selected unit cases in review5.log passed, including four independent probes. Operations checked the change against the joint regression table in c9115fee. The earlier drafts failed on recovery after a check ended, duplicate suppression or operator release. Only the consolidated revision passed review. Remote work still prevents overlap. This review covers source and selected tests only.

## Class-Closure Declaration

- **unbounded-self-action** — closure `guard`, enforced by `src/localVerify/LocalVerifyService.ts#reofferHealthDeclinedGreen`. Recovery coalesces wakeups and uses a bounded map with one merge lock. A changed flight may retry only at idle. tests/unit/localVerify/LocalVerifyService.test.ts covers release, supersession and a landing during a routine main check.
