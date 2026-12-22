Harm. Seven attempts to create schedules were refused in eight days.
Smallest change. Only the exact create action can proceed when the existing decision asks for missing permission or unknown scope.
Left out. The connector cannot verify task ownership, so all reads, edits and deletions stay governed. No ownership store is added.

# Side Effects of Personal Schedule Creation

**Version / slug:** group-session-schedule
**Date:** 2026-12-21
**Author:** Echo
**Change class:** correction — corrects: observed: seven schedule creations were refused — surface: schedule creation

## Summary of the change

An ordinary creation request no longer waits for an approval device when the default decision lacks a grant or a known audience.

## Decision-point inventory

The trust runtime checks the exact connector tool name and the original decision after the serving lease check. A refusal or an explicit request to ask stays in force.

## 1. Over-block

A session on another machine may forward to the holder. Requiring that session to be running on the holder would incorrectly exclude it.

## 2. Under-block

An unwanted schedule can consume subscription capacity. The change covers only creating a new personal task. It gives no authority over existing tasks.

## 3. Level-of-abstraction fit

The existing trust decision already distinguishes the two default reasons from explicit controls.

## 4. Signal vs authority compliance

The connector operation identifies the action. Prompt wording and inferred intent have no authority.

## 4b. Judgment-point check

A session still decides whether the person asked for a schedule. Existing approval requirements for later actions remain intact.

## 5. Interactions

Legacy decisions, explicit restrictions, unreadable history, sign-in requests and one-time approvals retain their existing results.

## 6. External surfaces

The connector creates the schedule. The gate sends no request to the connector itself.

## 6b. Operator-surface quality

The person sees the normal task result. The gate adds no card for an ordinary creation.

## 6c. Delight the user

The person can ask once for a reminder.

## 7. Multi-machine posture

The lease holder applies the same rule to forwarded requests. No task ownership data is stored.

## 8. Rollback cost

Reverting restores the earlier gate for future requests. Existing schedules continue until their owner changes them.

## Self-action

unbounded-self-action: n/a. This change makes one decision on a requested connector call. It introduces no scheduler, retry or self-trigger. A recurring task still uses its requested schedule.

## Related work

Existing approval handling already distinguishes a missing grant, unknown scope and an explicit decision to ask.

## Seen before

- **Searched:** The effect table, trust runtime and admission tests.
- **Found:** The connector creates personal tasks but cannot prove the calling session owns a task it reads.
- **Differs:** Only the exact creation operation changes.

## Evidence pointers

The unit, route and lifecycle cases exercise the same decision through the trust runtime.

## Class-Closure Declaration

The scope is a single existing creation operation. The existing controls on reading and mutating tasks provide the boundary.

## Second-pass review

**Reviewer:** No Security Stalls

The reviewer recommended removing the local session lookup and card rendering condition. Neither identifies the creator of a remote task. Both were removed, and the integration test checks the actual proceed response.
