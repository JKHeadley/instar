# Finished feedback work leaves the queue

## What Changed

Feedback work that is finished leaves the queue of the feedback fixer, so it is not repaired twice. A new report about the same fault brings it back.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the queue is read once after the next check of the fixer: finished work items are gone from it, and the count says the same number. Nothing is switched for it. The real sorting and fixer services were used with invented reports. Completed, archived and abandoned items leave the queue and its count, and a reopened one is back. An item that is missing or cannot be read stays. A report from before the closing does not keep finished work, a later one brings it back. The fixer notes a closing also with a limit of zero starts a day; its check starts nothing, sorts nothing and calls no model, and a second one changes nothing. A repair that failed again after its release is sorted again and offered again, also when reopening its work item fails. A report between the closing and its note keeps the item, also when the work item is changed later. After 30 days finished work is not sorted again and stays closed, while open work is. The running server was asked on both routes.
