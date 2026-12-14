<!-- bump: patch -->
## What Changed
The held copy of the running build now reports every folder it keeps, and why. When retirement keeps an older copy, the last pass result names the reason (for example `retire-preserved:package-differs`). A stat error other than not-found is reported as `stat-failed`, never treated as an already removed folder. An unrecorded staging folder that cannot be read is kept and named. Nothing that was kept before is removed now.

## What to Tell Your User
Nothing changes in what the machine keeps. If its held copy of the running build is ever left in place, the update status now says which folder and why, so it is quicker to sort out.

## Summary of New Capabilities
- `GET /updates/held-copy` names the reason for each folder the last pass kept.

## Evidence
Unit tests add five cases: a package change and a hand replacement at retirement, a marker changed after the move, a stat error on an interrupted retirement, and an unreadable staging folder. Each fails against the code before this change and passes with it.
