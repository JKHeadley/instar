# Check the conversation before repeating a message

## What Changed

Before repeating an agent message or reporting silence, Instar checks authenticated conversation metadata. An exact receipt stops delivery retries without claiming the question was answered.

## What to Tell Your User

You need do nothing. This helps prevent repeated received questions and incorrect non-delivery notices.

## Summary of New Capabilities

No new sending permission or setting. Automatic receipts identify the admitted message; the existing monitor distinguishes answered, received, pending and unknown evidence.

## Evidence

The Mini full runtime row passed all 3,135 cases in 303 files: 2,654 unit, 337 HTTP integration and 144 lifecycle cases, none skipped. Every one of the 299 requested consumer files was present; automatic selector additions account for the other four. The short row passed 925 cases; overlap is counted only once. The red row produced exactly all 59 planned failures among 591 cases; full names and error messages were read. Whole-program types passed on carried head 43c19e42. Invented cases cover two questions, lost-first/admitted-second delivery, exact receipts and resend copies, legacy unreferenced receipts, missing or truncated history, restart replay and a later queued message after earlier received questions. Normal green and planned-red receipt digests were independently checked; the full green row covered every requested file. The planned red run produced exactly 59 expected failures; their full names and messages were read. Missing-new-reader failures are expected on the product base; the other failures expose wrong oldest-row settlement, missing exact receipt fields or the named recovery behavior. No unexpected failed name appeared.
