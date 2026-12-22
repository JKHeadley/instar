Harm. One confirmed schedule creation waited for owner acceptance in seven days. Fourteen older refusals did not record a tool name, so the count is a lower bound.
Smallest change. Recognize the second exact spelling of the existing create operation under the same policy.
Left out. Reading and editing schedules, explicit restrictions and ownership rules stay unchanged.

# Recognize personal schedule creation from the live connector

**Version / slug:** group-schedule-spelling
**Date:** 2026-12-22
**Author:** Echo
**Change class:** correction — corrects: observed: One confirmed schedule creation waited for owner acceptance in seven days — surface: personal scheduling

## Summary of the change

An agent creating a personal reminder can use either spelling sent by the connector. A missing default permission alone no longer triggers a private approval prompt for the second spelling.

## Decision-point inventory

The trust runtime checks the name after the lease check. Only no-grant and unknown-scope decisions qualify. The menu lists mcp__codex_apps__automations_create. The Studio request journal recorded mcp__codex_apps__automations__create.

## 1. Over-block

A session tried to set up its own recurring report. The server already allowed that kind of request under the default policy. The tool menu used one underscore before the word create. The actual call used two. The server missed the match and put the report on hold. The request was later withdrawn because another report covered the same need.

## 2. Under-block

A prefix match would include edits to an existing task. Both spellings are compared literally. Tests keep peek and update governed under both prefixes.

## 3. Level-of-abstraction fit

The server already makes this decision. The correction belongs at the exact comparison.

## 4. Signal vs authority compliance

The caller cannot choose the result by changing a description. The server checks the operation.

## 4b. Judgment-point check

Only the named case changes. All other calls continue through the current policy.

## 5. Interactions

Reading and editing schedules, explicit restrictions and ownership rules stay unchanged.

## 6. External surfaces

The server now recognizes both exact names. It checks that the right machine is handling the request first. It still respects an explicit decision to block the request or ask you. This applies only when creating a schedule. Opening a task to read its details or changing an existing task still gets checked. The server cannot tell who owns a task from its number alone. No schedule starts on installation and the withdrawn request stays withdrawn.

## 6b. Operator-surface quality

The owner avoids an unnecessary private prompt. No new prompt or control is added.

## 6c. Delight the user

The ordinary request can finish without asking the owner to repeat a setup sentence.

## 7. Multi-machine posture

Only an updated machine making the decision recognizes the new case. No settings or stored grants change.

## 8. Rollback cost

Reverting restores the previous decision for future calls. Completed calls are unaffected.

## Self-action

This comparison starts no background work.

## Related work

The trust journey already handles the decision and the existing owner approval path.

## Seen before

- **Searched:** The Studio request journal, classification rules and trust admission tests.
- **Found:** One confirmed schedule creation waited for owner acceptance in seven days. Fourteen older refusals did not record a tool name, so the count is a lower bound.
- **Differs:** Recognize the second exact spelling of the existing create operation under the same policy.

## Evidence pointers

The focused run passed 9 tests in tests/unit/trust-journey-review-c.test.ts.

## Class-Closure Declaration

unbounded-self-action: n/a. One caller request receives one existing decision. No new trigger or retry is introduced.

## Second-pass review

**Reviewer:** Ladder Operations

Operations checked patch 53982c6c against 55fbc10a and confirmed the lease check, both existing reasons and the controls on peek and update remain. The reviewer read the focused results and found no safe cut.
