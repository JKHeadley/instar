# Keeping a successful test result after a release

Change class: correction — corrects: observed: one successful paired verification was discarded after a release commit — surface: local verification of ordered changes

Two computers can test a pair of changes together. If the first change lands and a release follows, the second computer may finish while the code host still shows an older preview.

The coordinator now checks exactly what the release changed and calculates how the second change would fit on the current branch. It can reuse the successful test only when that calculation agrees with the tested combination and any verified release changes. Otherwise the second change still needs its own test run.

You do not need to change any settings. When the checks agree, the second change can land sooner because the team avoids repeating a full test run.
