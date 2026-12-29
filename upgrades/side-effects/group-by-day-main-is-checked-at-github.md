# Side-Effects Review — By day the full check of main is left to GitHub

**Version / slug:** `group-by-day-main-is-checked-at-github`

**Change class:** correction — corrects: observed: on 28 December 2026 the server stood still for 128 seconds an hour while the full check of main ran beside it, and for 41 seconds an hour without it — surface: pages and messages on the machine that also runs the test line

## Three questions

1. **Harm removed, and how often:** the machine that serves the pages also runs the full check of main, for more than half an hour at a time. Measured on 28 December 2026 between 06:12 and 16:51: with that check the server stood still for 128 seconds an hour, without it for 41. By day somebody waits in front of those pages.
2. **Smallest change:** GitHub already runs every test file on main about once an hour. Between 07:00 and 23:00 a waiting full check takes GitHub's next complete answer about the commit it first waited with, or a newer one, instead of running here.
3. **Left out on purpose:** at night nothing changes, and the daily check of this machine stays. No test run before a landing becomes smaller. A few red files are not sent to another machine to be asked again; that way does not exist yet.

## What is known and what is inferred

- Known: tests that run only on a Mac are skipped at GitHub. Every landing still runs them on a Mac on its own. When two landings go side by side and no run saw both together, these tests are first seen together in the check at night. They are the tests for: the remote desktop (its host, capture, displays, setup, locked screen and mesh), the watchdogs that start and restart the server, the macOS start service and its log, the keychain readers, the private worktree dependencies with the sandbox for feedback runs, and single cases on the local network access, the platform probe, the crash log and the wedge check.
- Known: a green run at GitHub does not renew this machine's own baseline. So after five landings credited since its last own full run, no further one is credited until the check at night. That adds no work: under this setting a landing without credit starts no check of its own either.
- Known: when a red run names test files, those files are asked here first, about a minute's work. They are asked on the newest main, not on the commit GitHub tested, because the next landing goes onto the newest one.
- Known: a red run at GitHub that names a flaky test costs that minute each time.
- Known: landings that come while GitHub's run is under way are not part of its answer. They are left to the next one and to the check at night, as every landing on a healthy main is already today.
- Known: after a restart of the server the last answer is read anew from GitHub, within minutes.

## What changes

- `src/localVerify/LocalVerifyService.ts`: by day a waiting full check starts on no machine; it is answered by GitHub's run, or starts here after two hours of silence.
- `src/localVerify/hostMain.ts`: the hours, and when a run ended.
- `src/localVerify/serviceSeams.ts`: reads that time as well.
- `src/data/awareness/local-verify-main-check-by-clock.md`: the agents' note says the new rule.
- Three existing test files: new cases, none removed.

## 1. Over-block

A real fault in main can be seen later than today, by the time until GitHub's next run ends: up to about an hour and a half. The run before each landing is unchanged and catches the fault of a single landing.

## 2. Under-block

Without a complete answer from anywhere for two hours, this machine runs the check itself, once. The two hours begin when the check is queued, and a newer landing does not begin them anew. A run that could not begin its tests, a run of an older commit, a cancelled run, a run without an end time and an unreadable answer are no answers.

## 3. Level-of-abstraction fit

In the queue that decides whether a full check of main starts, beside the rule that already leaves a landing's check to the clock.

## 4. Signal vs authority compliance

No permission is touched. GitHub is only read, as before.

## 4b. Judgment-point check

None. The hour, the commit order and the outcome decide.

## 5. Interactions

A red main stops the line exactly as before, until a run that ended after the check was queued is green. A check ordered because of a suspicion starts here at once, and no older green answers it. A red without a test file's name, for example a build, makes main doubtful, and this machine confirms it at once. A red with file names changes nothing until the files have failed here too; then the full check starts here at once. A refused download is "not tested" and never green. A green taken from GitHub never answers a later red of GitHub's.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Nothing to do and nothing to set. on with the installation, wherever the setting mainCheckByClock is already true.

## 6c. Delight the user

By day the apps answer more evenly, because the longest test no longer runs beside them.

## Self-action
none new: fewer checks start by themselves. The one that starts after two hours of silence is today's check, once.

## Simplest robust route
simplestRobustRoute: Required outcome: by day no full check of main runs beside the server while GitHub answers. Failure prevented: a silence, an old answer or an untested run read as green. Guard: cases for this commit, a newer and an older one, a partial and an unreadable run, "not tested", two hours of silence, landings that keep coming, a run without an end time, both edges of the day, a red main that stays closed, and a machine that takes the lead.

## 7. Multi-machine posture
machine-local BY DESIGN: machine-local. Reason: only the machine that leads the test line decides about checks of main; when the lead moves, the new one follows the same rule.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every place that queues a check of main, the reader of GitHub's own runs, and the open changes to the same file
- **Found:** since an earlier change the reader looks at GitHub's runs every few minutes and asks this machine about red files; the clock already keeps a landing from starting a check of its own
- **Differs:** until now GitHub's answer was only told, and never stood in for a check here

## Constitution check

The constitution check has run once, on 28 December 2026 at 17:49: 113 rules, seven remarks. Two changed the code, each with a case.
- An older green without an end time could have counted as new: repaired. A run whose end is not known is no answer now.
- Answers about older commits could have put the check off until the night: repaired. The check keeps the commit it first waited with, and the two hours run from then, also when newer landings take its place.
- The hours and the two hours of silence: a choice, not a measured edge. By day somebody uses the pages, and GitHub answers about once an hour, so two hours are two missed answers. A check that is ordered because of a suspicion starts at once, at any hour.
- The limit of five credited landings and the other limits of the daily check: not touched here.
- Tests that run only on a Mac: named under what is known. Every landing runs them on its own; two landings side by side are seen by them at night, by this machine's own check, which stays.
- A red file that passes here: the notice about it goes out as before and names the files, so a fault that shows only at GitHub is still seen. Only the line is not stopped by it.
- Switching the rule off by hand after a real failure: not needed. A failed check makes main red, and the line stops by itself.

## Second-pass review

**Reviewer:** Studio Turns and Claude Builder Four (non-authors) read the whole difference twice on 28 December 2026 before the seal. They read the changes made after that as well. They found two harms: a test that fails only at GitHub would have closed the line, and an older green would have answered a suspicion. Both are repaired, each with a case. CODE PASS by both, by Claude Builder Four with one more line: a green taken from GitHub is no answer of this machine to a later red there. It is in, with its case.
 After that two cases were sharpened, with no line of the program touched; Claude Builder Four read them and the pass holds.
