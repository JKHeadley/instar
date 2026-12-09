<!-- bump: patch -->
## What Changed
The feedback sorter has a separate daily allowance for re-checking reports it has already sorted once. When that allowance was spent, every sorting run that skipped a re-check reported its stop reason as `call-cap-reached`, even when the same run sorted fresh reports normally. The queue-pace view and its tuner count `call-cap-reached` as a limit refusal, so those runs were counted as capped and the tuner stepped the sorting pace down.

Now a run reports `call-cap-reached` for a spent re-check allowance only when it decided nothing that run. A run that decided fresh reports carries no cap reason. A real daily-limit refusal (`reserveCall` refused) still reports `call-cap-reached` as before.

## What to Tell Your User
The feedback sorter was sometimes slowing itself down because it mistook a used-up re-check allowance for being out of calls, even while it was sorting new reports fine. It now only slows down when it really is held back. Nothing for you to do.

## Summary of New Capabilities
No new capability. The triage tick's stop reason is now accurate when only the re-check allowance is spent.

## Evidence
Unit tests in `tests/unit/feedback-factory/triage-service.test.ts` cover both sides: a spent re-check allowance with a fresh report decided gives no cap reason and a `succeeded` result; a spent re-check allowance with nothing else to decide keeps `call-cap-reached`.
