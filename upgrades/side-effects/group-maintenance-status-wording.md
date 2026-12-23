# Side-Effects Review — Group: Maintenance status wording

**Version / slug:** `group-maintenance-status-wording`

**Change class:** correction — corrects: observed: two maintenance status routes still attribute unavailability to a development restriction after watch-only maintenance reached the fleet — surface: the two 503 replies and capability description explain the possible causes and the ladder tracks the remaining development-only parts

## Summary of the change

Harm. Two maintenance status replies still blame a development restriction. One capability description names only the off switch. No user incident has been reported.
Smallest change. No setting changes these texts. Share one accurate explanation across the two reads, correct the description and track the three remaining development-only features together.
Left out. No change to startup, permissions, maintenance controls, restart decisions, settings or installed instructions.

## Composition

The status and lock-state handlers share one message. CapabilityIndex describes the same three conditions. The existing ladder registry gains one entry for the parts that still require a development agent. The overview is in upgrades/side-effects/maintenance-status-wording.eli16.md.

## Decision-point inventory

The handlers still return 503 when their reader is absent. The fleetScope plan still determines what starts. The ladder reads the existing wedgeRestart path and requires the parent machineMaintenance switch. Evidence remains subject to manual review under docs/specs/machine-self-maintenance.md.

## 1. Over-block

The replies list possible causes without concluding that maintenance was disabled. No read or action is newly refused. The control routes retain their current wording.

## 1b. Simplest robust route

Share one message between the two reads and align the capability description. Keep.
Use a single ladder entry with the existing parent requirement so a disabled development agent stays dark. Keep.
Infer a specific startup failure, add a configuration key or change the migrator. Cut.

## 2. Under-block

An unavailable lock reading reveals no lock state. The new entry has no authority to broaden availability. The latest grade for each reason replaces earlier grades. Repeated grades for L1 count once. The reader does not validate the reason labels, so the plan requires reviewers to verify each of L1 through L7 individually before a code change. Tracking is marked needed.

## 3. Level-of-abstraction fit

The routes know whether the readers exist. The startup plan owns their creation and remains unchanged. The registry describes the development-only group using its existing configuration path.

## 4. Signal and authority

Under docs/signal-vs-authority.md both the reply and the rollout entry are signals. Neither can start a service, offer enrolment or restart a machine.

## 4b. Judgment-point check

Reviewers judge the live proofs. The status response lists alternatives because an absent reader alone cannot distinguish them.

## 5. Interactions

The fleet watch entry remains intact. The separate sensitive entry uses the existing evidence log. Its metrics count recorded outcomes without producing observations. No producer or automatic advancement is added.

## 6. External surfaces

GET /machine-maintenance and GET /machine-maintenance/lock-state retain HTTP 503 and enabled false. Only the error text changes. The capability description changes and the rollout list gains one item. The pool response stays unchanged.

## 7. Multi-machine posture

Each agent reports its own readers. Older installations retain the previous wording until updated. No peer protocol or shared state changes.

## 8. Rollback cost

Revert the patch and update normally. No settings or historical data require conversion.

## Conclusion

Tier 1. This correction changes explanations and tracking. The actual startup and control decisions remain in place.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no action, retry, recurring task or automatic promotion.

## Evidence pointers

The fleet test checks the capability wording and the ladder with development mode on, off and explicitly disabled maintenance. The lifecycle test checks a missing lock reader with working status, then a missing status reader. Existing integration cases cover authentication, absence and healthy watch-only reads.

## Related work

Change #4950 made watch-only reporting available across the fleet. The remaining development-only controls follow the original machine maintenance specification.

## Seen before

- **Searched:** The maintenance routes, CapabilityIndex, PostUpdateMigrator, fleetScope, the registry and related tests on 003fec91.
- **Found:** Two stale development-only errors, an incomplete 503 description and a fleet entry covering the watch-only rollout.
- **Differs:** The explanation follows the existing startup conditions. The development-only group has its own tracking entry.

## Second-pass review

**Reviewer:** Independent change reviewer (jobs_review)

I concur with the Tier 1 correction on `5a7644aa`. Under Rule 116, keep the shared explanation, keep the parent-gated ladder entry, and cut inferred diagnoses, new settings and migration. The partial-startup test covers working status alongside an unavailable lock reader. Rule 26’s ambiguity remains in the required `enabled: false` field. The message accurately describes reader availability. The latest outcome per reason counts once, and manual review must verify L1–L7 individually. Rules 78 and 72 remain open for automatic evidence capture and an enforced graduation deadline. The soak only prompts review. Sensitive, code-only advancement preserves existing authority. Trust and coherence are Values. I reviewed the excluded artifact separately and ran no tests.
