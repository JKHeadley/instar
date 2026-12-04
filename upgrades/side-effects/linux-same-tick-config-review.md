# Side-effects review for same-timestamp job settings and review retries

**Change class:** Change class: correction — corrects: observed: changes sharing a filesystem timestamp reused stale state — surface: project drift reports, job settings and reply review

## Summary of the change

Two runtime files and two unit files. The scheduler reads the current configuration bytes when its injected reader is unavailable. Reply review recognises same-file transcript growth at an unchanged time and performs one fresh review. Two independent review rounds requested a bounded reset and stronger assertions. The final independent review found no blocking issue.

## Decision-point inventory

The scheduler continues to resolve the same settings. The reply reviewer can start one additional review for an ambiguous same-tick append.

## 1. Over-block

A background append can cause an extra review. A single retry chain allows this only once. The next retry consumes its usual budget.

## 2. Under-block

File growth alone cannot waive a review. The existing hard-block and reviewer path run for the newly recognised case. Parsing an invalid configuration retains its existing fallback behavior.

## 3. Level-of-abstraction fit

The scheduler owns fallback configuration parsing. Session retry state owns transcript observations and the retry budget.

## 4. Signal vs authority compliance

File growth signals that the prior context changed. The existing policy and reviewer evaluate the reply. See [Signal vs Authority](../../docs/signal-vs-authority.md).

## 4b. Judgment-point check (Judgment Within Floors standard)

Matching filesystem identity and byte length describe a file observation. They cannot identify the author of an append.

## 5. Interactions

The scheduler trades a synchronous stat for a synchronous content read. Parsing is reused for identical content. The injected reader still takes precedence. The additional retry marker exists only in process memory.

## 6. External surfaces

The changes use existing settings and existing reviewer results. No API or persistent data format changes.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

An operator's rapid job-settings update takes effect on the next disk-backed read.

## 6c. Delight the user (Delight the User standard)

A retry can use the new conversation context without consuming an old retry on that first ambiguous append.

## 7. Multi-machine posture (Cross-Machine Coherence)

Observations are local to the scheduler or reviewer process. No shared lease or remote identity changes.

## 8. Rollback cost

Reverting this change restores the former cache and retry decisions. No data conversion is required.

## Conclusion

The new case preserves review authority, and the retry budget stays bounded.

## Second-pass review (if required)

Independent review traced scheduler calls, identified the risk of repeated ambiguous appends and checked the revised fixture. The final review confirmed that the next append cannot reset the same retry chain again.

## Evidence pointers

The scheduler regression writes two settings files with identical timestamps. The reviewer regression checks reviewer invocation, the explicit blocking result, and the subsequent retry count. The separate timestamp-advance fixture sets the earlier timestamp directly.

## Class-Closure Declaration (display-only mirror)

These fixes address two additional places where timestamp equality hid a real update during a full Linux run.
