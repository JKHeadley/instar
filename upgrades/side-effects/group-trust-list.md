Harm. One trust-list lookup sent the owner a private acceptance message in 24 hours. On December 21 the owner asked to stop unnecessary bot requests.
Smallest change. Treat only the exact Threadline trust tool with the action list as a read.
Left out. Grant, revoke, other actions and the approval chat stay unchanged.

# Read the Threadline trust list without an approval prompt

**Version / slug:** group-trust-list
**Date:** 2026-12-22
**Author:** Echo
**Change class:** correction — corrects: observed: One trust-list lookup sent the owner a private acceptance message in 24 hours — surface: Threadline trust lookup

## Summary of the change

Agents can check the list of contacts and their trust levels without asking you to accept approval messages. Listing contacts cannot grant or remove access.

## Decision-point inventory

The effect classifier compares the full tool name mcp__threadline__threadline_trust and the literal action list. The admission decision uses the existing rule for reads.

## 1. Over-block

An agent checking who it already knows can ask for the trust list. Before this change that lookup could start an approval conversation. On the Studio one such lookup sent a setup message to the owner. The list request stopped before it could return the contacts. No approval card followed.

## 2. Under-block

Exempting the tool by name alone would also exempt changes to trust. The test checks grant, revoke, unknown, missing and differently spelled actions.

## 3. Level-of-abstraction fit

The server already makes this decision. The correction belongs at the exact comparison.

## 4. Signal vs authority compliance

The caller cannot choose the result by changing a description. The server checks the operation.

## 4b. Judgment-point check

Only the named case changes. All other calls continue through the current policy.

## 5. Interactions

Grant, revoke, other actions and the approval chat stay unchanged.

## 6. External surfaces

The name and action must match exactly. Reading the list leaves each contact at its existing trust level. A request that changes trust still goes through the same checks. A misspelled action or a missing action still gets checked. Reading a single profile and reviewing a history of trust changes keep their previous rules. This change leaves the way messages are sent alone. It also leaves existing approval requests alone.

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
- **Found:** One trust-list lookup sent the owner a private acceptance message in 24 hours. On December 21 the owner asked to stop unnecessary bot requests.
- **Differs:** Treat only the exact Threadline trust tool with the action list as a read.

## Evidence pointers

The focused run passed 46 tests in tests/unit/trust-journey-governed-effects.test.ts.

## Class-Closure Declaration

unbounded-self-action: n/a. One caller request receives one existing decision. No new trigger or retry is introduced.

## Second-pass review

**Reviewer:** Ladder Operations

Operations checked patch 40c29615 against 55fbc10a and confirmed that only list reads the profiles without the approval step. The reviewer read the focused results and found no safe cut.
