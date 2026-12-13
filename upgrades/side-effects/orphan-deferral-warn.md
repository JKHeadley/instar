# Side-Effects Review — orphan-deferral check becomes a warning

## Summary of the change
`scripts/instar-dev-precommit.js` Step 7.5 used to refuse a commit when a staged spec held "later work" wording (deferred, follow-up, out of scope today, not in this PR, preemptive fix) without a tracked marker. It now prints the same list as a warning and lets the commit continue. The detector, the tracked-marker rule and the logged override are unchanged. Tests flipped from "refused" to "passes with a WARN line"; the paperwork-warn-switch spec, its overview and the instar-dev skill text are updated to match.

## Decision-point inventory
One local commit hook decision, from refuse to warn. CI, Local Verify, safe-merge and the push hook are untouched.

## 1. Over-block
Removed: the check no longer blocks anything.

## 2. Under-block
A spec can now land naming later work no one recorded. Of the five real harms (machine down with no way back, data lost, owner's things or a credential exposed, a wrong message to a person, money spent), it prevents none. Later work is tracked as dated commitments, and the warning still names each mention.

## 3. Level-of-abstraction fit
It stays where it was: a wording check in the local commit hook.

## 4. Signal vs authority compliance
Moves a wording heuristic from authority to signal, which is where a string match belongs.

## 5. Interactions
Paperwork warn mode: this check used to be listed as staying refusing; that line is removed and the spec says why.

## 6. External surfaces
None. Only people committing to instar see the hook.

## 7. Rollback cost
Revert the one commit. No data or config migration.

## Second-pass review
**Reviewer:** Scaling the Test Line (DO NOT CONCUR at 726a102a, 16:37, message 40692833).
Scaling named "service left down with no way back", citing PR #284, where a deferred fifth fix caused an outage two days later. It later narrowed the finding to the explicit-deferral case and agreed that a wording check cannot prove the work is complete (message 95f8ae6a).

**Decision:** the Chief of Staff, WARN (16:39, message ff68d4e6), as the second view. The #284 outage came from an unbuilt fix; this check reads a sentence, and a reworded phrase passes it. The dated commitment record is what guards that harm, and the warning still prints every mention. The trace records the reviewer as not concurring.
