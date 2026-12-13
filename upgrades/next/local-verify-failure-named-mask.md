<!-- bump: patch -->
Change class: correction — corrects: observed: the private failure summary of a local verify run kept test names, assertion messages and suite messages without masking recognized credentials, which the original #3739 tested and the landed #4669 code left out — surface: the named failure text written to the private failure summary is masked for recognized credential formats, and any part the parser may have cut is withheld behind a fixed notice or reason instead of being trimmed and kept
Side effects: upgrades/side-effects/local-verify-failure-named-mask.md

## What Changed
The private failure summary of a local verify run now masks recognized credentials in test names, assertion messages and suite messages, and withholds any part the parser may have cut behind a fixed notice, so a partial value is never kept.

## What to Tell Your User
Nothing changes for you. Failure details kept on the machine are a little safer.

## Summary of New Capabilities
None. A masking correction in a private diagnostic file.
