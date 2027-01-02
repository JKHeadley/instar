- **Harm:** The files page has a setting that names the folders it may show. The default means the whole project. With the path rules of Windows the server did not recognise that setting, so the page would list no folder and open no file there. A trial of the routes with those rules showed it on 1 January 2027. Nobody is known to have been affected.
- **Smallest change:** one function writes a path the way the setting is written, and one asks whether it lies in an allowed folder. The tests before and after links are followed, the first list and the start of the search use them. With the path rules of Windows a request that holds a colon is refused first, because Windows reserves that sign in file names.
- **Left out on purpose:** editing. With the path rules of Windows a file opens to be read, and the page offers no editor, as today. Every other refusal stays. The setting itself, the page and the answers of the routes are unchanged.

# Side-Effects Review — Group: the files page recognises its folders with Windows paths

**Version / slug:** `group-files-page-recognises-windows-folders`

**Change class:** correction — corrects: observed: on 1 January 2027 a trial with the path rules of Windows found that the default folder setting of the files page was not recognised as the whole project — surface: the files page of the dashboard

## Summary of the change

fileRoutes.ts gets asListed and isInAllowedFolder; five places that compared a path with the folder setting use them. checkRelativePathAllowed refuses a colon with the path rules of Windows. A test helper lays the path rules of Windows over a real folder.

## Composition

The single member is upgrades/side-effects/files-page-recognises-windows-folders.md, with its plain record upgrades/side-effects/files-page-recognises-windows-folders.eli16.md and its release fragment upgrades/next/files-page-recognises-windows-folders.md.

## Decision-point inventory

Is this path in an allowed folder? The answer is a comparison of two texts. No judgment is made and no model is asked.

## 1. Over-block

None for ordinary files: Windows does not allow a colon in a file name. On macOS and Linux a colon stays a letter, and a case holds that.

## 2. Under-block

A single allowed folder admits only itself and what is in it, by whole segments; cases hold that for a neighbour with a similar name and for a link that leaves the folder.

## 3. Level-of-abstraction fit

Simplest sound route: the rule stands once, beside the routes that ask it. A repair in each place would keep five spellings of one rule.

## Framework generality

The routes belong to the server. They are the same for every program a session runs in.

## 4. Signal and authority

No new authority. The setting of the owner is read the same way on every system. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call is added.

## 5. Interactions

The list of what is never served is asked before and after this check, as before.

## 6. External surfaces

No route, page, setting or message is added or removed. On Windows routes that refused an allowed path now answer it.

## 7. Multi-machine posture

Each computer answers for its own files. Nothing is sent to another computer and nothing is stored.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Conclusion

The folder setting of the files page means the same with the path separator of Windows as with that of macOS and Linux. To be looked at after the installation: Claude Builder Four, by 12 January at 18:00 Pacific, has the files page opened once on a real Windows computer with an invented file. It is written in the list of looks of that session.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

## Evidence pointers

tests/unit/fileRoutes-link-allowed-paths.test.ts, tests/e2e/files-never-serve-key-material-alive.test.ts and the helper tests/helpers/windowsPaths.ts. To be looked at after the installation: Claude Builder Four, by 12 January at 18:00 Pacific, has the files page opened once on a real Windows computer with an invented file. It is written in the list of looks of that session.

## Seen before

- **Searched:** every place in the file routes that compares a path with the folder setting, and the tests and the spec of that setting.
- **Found:** the link route once had its own copy of this rule, and the copy did not know the default setting either. That was repaired by sharing one check. The check after links, the first list and the search still spelled the rule on their own.
- **Differs:** here the separator of the operating system is the cause, and the remaining spellings now share one function too.

## Constitution check

One completed run on the constitutional record on 1 January 2027 at 08:44 Pacific, 113 standards, 0 possible points, all answered here:

- **An earlier run on the same day** named the rule that a feature is proven in front of its user. That was right. The words for the user had said that the page can show the project on Windows. They now say what was tried: the path rules of Windows, on the routes of a running server. The look on a real Windows computer has an owner and a date in part 3.

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, on 1 January 2027, on the final version.

**Verdict:** PASS

1. The reviewer read the change against its base, with the helper and the tests, and agreed to one shared comparison in place of five spellings.
2. The reviewer asked that a request with a colon is refused with the path rules of Windows, before anything else. That was added with an invented case, and a second case holds that macOS and Linux keep such names.
3. Editing stays off on Windows, as before. The reviewer agreed to leave it.
4. The helper stands in for the path rules only. No test ran on a Windows computer; the look there is planned with a date and an owner.
5. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.
6. Three cases of tests/unit/voice-transcription-local.test.ts skip themselves on the Linux test machine, because the speech program they need is not installed there. They do not touch this change and are not counted as passed.
