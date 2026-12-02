# See Whether a Specific Feedback Group Qualifies

Today the automatic fixer can tell us about its queue, but it cannot inspect one selected group through its normal practice cycle while the daily start limit is zero. That matters while we are preparing the first controlled run. We need to see where the intended low-risk problem sits and whether the current selection rules would consider it.

The new preview takes the exact group identifier and applies the same eligibility and ranking rules the fixer already uses. It tells us whether the group qualifies and where it sits among eligible work. It also shows the start limit and the most recent observation of executor readiness, so we can see the difference between an eligible report and a system that is permitted to run.

Looking up a group will never start a worker, use up an attempt, write a decision, or publish a change. A standby machine asks the current owner for the answer. If the owner cannot be reached, the preview reports that failure instead of repeating an old answer. The full ability to authorize exactly one live attempt remains a separate change.
