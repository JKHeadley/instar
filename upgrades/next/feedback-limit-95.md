<!-- bump: patch -->
## What Changed

Feedback review and feedback sorting use a verified subscription account until it reaches 95 percent of a usage window; the limit was 75. A drain run that finds nothing due only because a refused account put the reports back now ends `degraded` with `readiness-account-refused` instead of `no-op`.

## What to Tell Your User

Feedback reports are now reviewed until an account is nearly used up, so the review no longer stops near the end of a busy week.

## Summary of New Capabilities

When feedback review is held up because no account has room, every run says so until it works again.
