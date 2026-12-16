# Check failed files first on unchanged main

**Change class:** correction — corrects: observed: a single failing change cost an extra full run on a verified base and the journal wrongly reported a head change — surface: local verification queue and audit

## Decision-point inventory

The existing stale-head and shared-file triggers keep their thresholds. When the current main commit already has a healthy pass and a current independent baseline, the coordinator checks the final failing files first. An interrupted isolation retry contributes no file.

## 1. Over-block

An incomplete report, an ambiguous file selection or an unhandled error costs a full check and raises an alert. The diagnostic uses the local queue and suite slot.

## 2. Under-block

An isolated pass can miss failures caused by suite order. It grants no credit, clears no failed change and leaves independent checks due. A reproduced failure queues a full check. Only the full result can change main health.

## 3. Level-of-abstraction fit

The service owns queue priority and evidence. The existing runner owns the disposable checkout, build, inventory and reports.

## 4. Signal vs authority compliance

A diagnostic has its own result type. Its outcome cannot be used to authorize a merge or refresh a baseline.

## 5. Interactions

A new head or an independent full request takes precedence. A returning diagnostic cannot displace a full check. Same-head queued diagnostics combine their paths. The coordinator observes existing maintenance windows.

## 6. External surfaces

The journal distinguishes the triggering reason and the diagnostic outcome. No new endpoint or configuration is needed.

## 7. Multi-machine posture

Only the coordinator launches this diagnostic. Existing peer and full verification rules apply to subsequent full checks.

## 8. Rollback cost

Revert the change while idle. No durable format needs migration.

## Seen before

- **Searched:** The shared failure detector, main queue, existing advisory peer diagnosis and the December 15 verifier journal.
- **Found:** 15 Dec 2026: after a passing main check, the first failure of change 4727 queued a full check under a misleading head change label.
- **Differs:** The main checkout now runs the selected files with their own lane configurations before escalating. The separate peer comparison stays advisory.

## Self-action

A failed or inconclusive diagnostic enters the ordinary full queue once. A full main result cannot trigger another focused check.

## Second-pass review

**Reviewer:** Jobs and Projects, non-author, static review.

Jobs requested coalescing on both return paths and checking failure evidence before classifying it. Jobs concurred on the fixes in a53d4702 and the lifecycle type annotation in 9434eb8d.
