# An old Done button no longer closes a project

## What Changed

The Chief of Staff asks at most once a day whether a tracked project is finished. A project without a usable Work Board card gets that question with a single Done button. That button carried only the project, so an old one could close a project its owner had reopened or paused in the meantime. The button now belongs to its message. It counts only under the newest such message, and only while the owner has not paused, resumed, closed or reopened the project, confirmed a new list for it or answered "Not yet" since. Buttons sent by earlier versions no longer count.

## What to Tell Your User

An old Done button in the chat no longer closes a project. It answers that the question is old and says how the project stands. Only the button under my newest question of that kind still works.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change but with the new tests, on a home PC on 29 December 2026, on release 1.3.2981 joined with 1.3.2982: exactly the planned 8 cases fail. In tests/integration/cos-measured-restore.test.ts an old Done closes the project after a reopening, after a pause, during a pause that lands with the tap, under an older message, after a new list and after "Not yet". In tests/unit/ChiefOfStaffLoop.test.ts 2 cases miss the mark in the name of the button. The other 143 cases of the two files pass, none was skipped. With the change, on 29 December 2026: the three edited test files pass three times in a row on a home PC, on release 1.3.2981 joined with 1.3.2982 (199 cases each time, none skipped): 03:34:30 to 03:37:43, 03:38:50 to 03:40:39 and 03:46:08 to 03:48:35. A further run, 03:38:58 to 03:41:37, overlapped the second and passed too. Of the 58 named files 56 pass in one run of the whole suite on release 1.3.2982, joined with other changes that wait to be published. The other two, tests/unit/momentum-replay.test.ts and tests/unit/no-silent-fallbacks.test.ts, had four red cases in that run, each caused by another change in the same tree; both files are green in a second approved joined run, on release 1.3.2982 with this change and others, without the changes that caused the red. Together: 1181 cases, ten more are switched off in main itself, before this change: cases of tests/unit/momentum-replay.test.ts, which need a script that only an agent's own home holds. One of the 56, tests/unit/chief-of-staff-surfaces-wiring.test.ts, changed in release 1.3.2982 and also passes on the home PC, on the final commit (10 cases, none skipped). The look on a test agent through real Telegram is owed after the installation. The cases replace the network, so they do not show Telegram itself.
