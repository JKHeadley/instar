Harm. From December 15 UTC to the first read tonight, the Studio logged 817 merge refusals and 13 admissions. Two read-only refusals were reported at that point. Turns reported two more false matches later. The log cannot establish how many others were false matches.
Smallest change. Keep the event count and add a fixed reason and session only when the first parser row is a refusal. The command field stays empty.
Left out. No added logging after timed lookups, no decision changes, no retry of a refused operation and no change to #4951.

# Record why the command guard stops a possible merge

**Version / slug:** group-merge-refusal-reasons
**Date:** 2026-12-21
**Author:** Echo
**Change class:** correction — corrects: observed: merge refusals lacked a reason and session — surface: shell command guard

## Summary of the change

Record a fixed category and session in the existing refusal log when the first parser result is a refusal. Keep command text out of this record.

## Decision-point inventory

Both installed scripts label an explicit first-row refusal before the existing metadata event and exit. They clear the flag before a lookup. No later row starts the detail logger.

## 1. Over-block

The parser and refusal messages stay unchanged. A failed log write leaves the existing decision intact.

## 2. Under-block

After a timed lookup a second Python process could consume the remaining hook time. The first-row check excludes that path, including a later refusal in a compound command.

## 3. Level-of-abstraction fit

Reuse the existing local logger and fixed reason names. Changes to parser wording can affect counts. Unmatched explanations have a generic category.

## 4. Signal vs authority compliance

A log entry cannot authorize an operation or change a decision.

## 4b. Judgment-point check

A session can check its own history by time. A category does not establish a false match. An unavailable session name, write failure or full log limits attribution.

## 5. Interactions

All decisions keep the original event stream. The detailed log shares the existing 5 MB cap. It can fill sooner.

## 6. External surfaces

No network call is added. Only the fixed label, session, timestamp and empty command field reach the new local row.

## 6b. Operator-surface quality

People see the same refusal and advice. The local record supports diagnosis without copying other messages.

## 6c. Delight the user

No screen changes. The existing explanation remains visible and the session can trace a refusal without reproducing it.

## 7. Multi-machine posture

New installs and the built-in update writer emit identical additions. The standalone template has no merge gate. Each machine keeps its own log.

## 8. Rollback cost

Revert and refresh built-in hooks. Existing records remain readable. No conversion is required.

## Self-action

The hook appends a local record on an existing refusal. It schedules nothing and retries nothing.

## Related work

The fail-closed guard specification covers the lookup deadline. The separate change in #4951 concerns command recognition.

## Seen before

- **Searched:** Guard history, fail-closed tests and the separate guard patch.
- **Found:** #4853 separates test timing from command decisions.
- **Differs:** This adds attribution while retaining the lookup budget.

## Evidence pointers

The author compared the original and revised scripts on six cases per writer using a stub. All twelve pairs returned the same result and message. A separate 24-case comparison preserved decisions and messages and produced 17 detailed rows with empty command fields.

## Class-Closure Declaration

The change covers explicit first-row parser refusals only. It does not classify every refusal or fix any false match.

## Second-pass review

**Reviewer:** Operations

Operations reviewed patch dbe65ef9 on both bases and closed the timing and disclosure findings in 7c74fe9a. This was source review. The author ran the fixture comparisons.
