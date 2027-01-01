- **Harm:** Paths can be written with two kinds of separators. One check in the file routes compared them as the operating system writes them, and its list is written with the other kind. Run with the path rules of Windows, the check gave another answer than on macOS and Linux. A trial of that function showed it on 29 December 2026. Nobody is known to have been affected.
- **Smallest change:** one call in one function: after the path is put in order, the separator of the operating system is written the way the list is written.
- **Left out on purpose:** the list itself, every other check of a path, the settings of the file page, and every route. The function for writing needed no change of its own, because it asks this one.

# Side-Effects Review — Group: path checks fold separators in one more place

**Version / slug:** `group-path-checks-fold-separators`

**Change class:** correction — corrects: observed: on 29 December 2026 one path check, run with the path rules of Windows, gave another answer than with those of macOS — surface: the file routes of the server

## Summary of the change

fileRoutes.ts writes the separator of the operating system as a slash in isNeverServed, after path.normalize. A unit case walks the whole list with the path rules of Windows, and an end-to-end case asks the running server.

## Composition

The single member is upgrades/side-effects/path-checks-fold-separators.md, with its plain record upgrades/side-effects/path-checks-fold-separators.eli16.md and its release fragment upgrades/next/path-checks-fold-separators.md.

## Decision-point inventory

Is this path on the list? The answer is a comparison of two texts. No judgment is made and no model is asked.

## 1. Over-block

None for ordinary files; a case holds that with the path rules of Windows too.

## 2. Under-block

The change is about the separator alone and claims nothing else.

## 3. Level-of-abstraction fit

Simplest sound route: all readers of the list go through this one function, and the check for writing asks it as well. A second fold in every caller would have to be kept equal.

## Framework generality

The routes belong to the server. They are the same for every program a session runs in.

## 4. Signal and authority

No new authority. An existing rule is applied to both ways of writing a path. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call is added.

## 5. Interactions

The check after links are followed uses the same function and gets the same repair.

## 6. External surfaces

No route, page, setting or message is added or removed.

## 7. Multi-machine posture

Each computer answers for its own files with the same rule. Nothing is sent to another computer. The rule does not ask who reads: it is the same for the owner, a member and a guest, as before.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Conclusion

This check reads its list the same way with the path separator of Windows as with that of macOS and Linux. To be looked at after the installation: Claude Builder Four, by 9 January at 18:00 Pacific, has the installed function read once on a real Windows computer with invented names. It is written in the list of looks of that session.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

## Evidence pointers

tests/unit/fileRoutes-never-served.test.ts and tests/e2e/files-never-serve-key-material-alive.test.ts. To be looked at after the installation: Claude Builder Four, by 9 January at 18:00 Pacific, has the installed function read once on a real Windows computer with invented names. It is written in the list of looks of that session.

## Seen before

- **Searched:** the functions of the file routes that compare a path with a list, and the tests that name them.
- **Found:** the check for writing folds the separators first and then asks the check repaired here, which put them in the order of the operating system again.
- **Differs:** this one folds only the separator of the operating system. On macOS and Linux a file name may contain the other sign, and such a name keeps its answer.
- **No other open change** touches this function.

## Constitution check

One completed run on the constitutional record on 1 January 2027 at 07:21 Pacific, 113 standards, 2 possible points, all answered here:

- **The simplest route (Occam's Razor):** the record has no field of that name in this form of paper; the line "Simplest sound route" under part 3 is that answer. The guards that exist were read: every route of the file page asks this one function, before and after links are followed, and the check for writing asks it too. So one expression in the function is the shortest repair, and no new guard is added.
- **The second reader (No Deferrals):** the review of the final version was done before the seal, and its text was not yet in the paper that was checked. It stands under "Second-pass review".

An earlier run on the same day asked whether folding every backslash could refuse a file on macOS or Linux whose name holds that sign. That was right. The change was narrowed before the seal: only the separator of the operating system is folded, so nothing changes there.

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, on 29 December 2026, and again on the final version on 1 January 2027.

**Verdict:** PASS

1. The repair is one expression in the function that every file route asks.
2. The first version folded every backslash. The final one folds only the separator of the operating system, so every answer on macOS and Linux stays as it was. The reviewer read that version and passed it.
3. Both new cases use the path rules of Windows and put the real ones back at the end. The end-to-end case compares the stated reason as well as the status.
4. No test ran on a Windows computer. The look there is planned with a date and an owner.
5. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.
6. Three cases of tests/unit/voice-transcription-local.test.ts skip themselves on the test Mac, because the speech program is not installed there. The condition stands in that file on the main branch, and this change does not touch it.
