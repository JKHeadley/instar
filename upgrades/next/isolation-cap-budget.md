<!-- bump: patch -->
## What Changed
When several test files fail in one part of a verify run, each is now retried on its own as long as no more than six failed, up from three. A single shared cause, such as a busy machine, often fails several files at once, and the old limit of three refused the retry in exactly that case. A real break still fails, because a file only clears by passing on its own, and the existing limit of six retries per run still caps the cost.

## What to Tell Your User
Nothing changes for you. Fewer updates should be held up by test failures that only happened because a machine was busy.

## Summary of New Capabilities
No new capability. The per-lane retry cap now equals the whole-run retry budget (6).

## Evidence
Studio main check on a53ed93f, 12 Dec 2026 11:50 PT: five integration files failed, and the log shows isolation-rerun-skipped, reason too-many-failures, so none was retried; the same head passed on the second machine. Unit tests now express the over-the-cap cases in terms of the cap, so they keep checking the refusal at seven files.
