# Sorting is not reported as "out of calls" when it was not

The feedback sorter has a small daily allowance for re-checking reports it has already seen once. When that allowance is used up, the sorter skips those re-checks and keeps sorting new reports.

Until now, any run that skipped a re-check said it stopped at the daily call limit, even when it had just sorted new reports normally. The pace controller reads that as "the sorter hit its limit" and slows the sorter down, so new reports waited longer for no reason.

Now a run says it hit the call limit only when the spent re-check allowance held back everything: nothing new was sorted. A run that sorted new reports is recorded as a normal run.
