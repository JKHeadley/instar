# A constitution check whose findings could not be read no longer looks clean

## What Changed

Before: a list of unreadable entries became an empty list, and an empty list means clean. After: it becomes "not checked" with the reason "unparseable". A truly empty list from the model still means no findings.

## What to Tell Your User

When I check a plan against my rules and cannot read the result, I now say that it was not checked.

## Summary of New Capabilities

None. This is a correction.

## Evidence

When the model names violations but not one of them can be read, the constitution check reports "checked, no findings". No live case is known; the fault is shown by a test that fails on the present code. The check runs on every change, so one such answer would pass as a clean one. Changed test file: tests/unit/standards-conformance-gate.test.ts. New case: a list with only an unknown rule and a list with wrong field names count as unread, and an empty list counts as clean. On the old code 1 of 33 cases of this file fail, the ones this change is for; with the change all 237 cases of 17 test files pass, none skipped. No live case is known. It has not yet run on a live server.
