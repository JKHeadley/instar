One local regression test showed inconsistent handling of saved links. No customer impact was measured.
Reduce the work needed to verify a link.
Keep existing links, permissions and owner actions unchanged.

# Saved link verification

**Change class:** correction — corrects: observed: repeated link checks did unnecessary work in a local fixture — surface: saved links in project notices

## Summary of the change

Tier 2. One source file adds 19 lines and removes 13. Three test files cover the behavior from the project loop through the running server. The correction reduces repeated work while keeping the existing rules for saved links.

## Decision-point inventory

The project loop checks the link and the current project. The owner retains the choice described in the original notice.

## 1. Over-block

A recent change on another machine may take a short time to appear. The owner can reopen the same link after the project list refreshes.

## 1b. Simplest robust route

Reuse the existing short project read window. This keeps the change local and requires no new service or configuration.

## 2. Under-block

The current project record still governs the action. A previous check alone cannot authorize an action.

## 3. Level-of-abstraction fit

The project loop already handles both the notice and the owner's choice. The browser needs no new logic.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md a recent snapshot is a signal. The current record and the original link rules remain authoritative.

## 4b. Judgment-point check

The change makes no judgment about the owner's intent. It preserves the existing choice for earlier notices.

## 5. Interactions

Local writes invalidate the existing view. A refresh on another machine follows the existing project read cycle.

## 6. External surfaces

Saved links continue to open in the browser. No new address or sign-in is required.

## 6b. Operator-surface quality

An owner can keep the original notice and use its link again.

## 6c. Delight the user

The owner has no setup or migration step.

## 7. Multi-machine posture

Each server maintains its own temporary view. The existing shared records remain unchanged.

## 8. Rollback cost

Reverting the code restores the previous read behavior. No data conversion is needed.

## Self-action

The change starts no background work.

## Related work

The approved measured done items specification describes the owner's choice in section 2.3 and the project check in section 2.6.

## Seen before

One local regression test failed on the base. No customer incident count is inferred from the fixture.

## Evidence pointers

All 44 focused tests passed after the correction. The screen includes the route and server lifecycle tests.

## Class-Closure Declaration

unbounded-self-action: n/a. The change schedules no work and creates no retry.

## Second-pass review

**Reviewer:** Operations

Operations reviewed the source and all three test tiers. The reviewer suggested keeping the project present while changing its records. Operations checked the revised test separately. All 44 focused tests passed with that revision. The automated constitution advisory withheld sensitive input. The assessment above covers the authority boundary and the short refresh delay.
