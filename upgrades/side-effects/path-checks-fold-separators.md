# Path checks fold separators in one more place: side effects

**Change class:** correction — corrects: observed: on 29 December 2026 one path check, run with the path rules of Windows, gave another answer than with those of macOS — surface: the file routes of the server

Tier 1. Runtime file: src/server/fileRoutes.ts. Test file: tests/unit/fileRoutes-never-served.test.ts and tests/e2e/files-never-serve-key-material-alive.test.ts.

- **Harm removed.** Paths can be written with two kinds of separators. One check in the file routes compared them as the operating system writes them, and its list is written with the other kind. Run with the path rules of Windows, the check gave another answer than on macOS and Linux. A trial of that function showed it on 29 December 2026. Nobody is known to have been affected.
- **Smallest change.** One call in one function: after the path is put in order, the separator of the operating system is written the way the list is written.
- **Left out on purpose.** The list itself, every other check of a path, the settings of the file page, and every route. The function for writing needed no change of its own, because it asks this one.
- **Over-block and under-block.** None is added on macOS and Linux: their separator is the one of the list already, so the new step changes no letter. On Windows a path on the list is refused, as it was meant to be.
- **Failure.** The function has no new way to fail. It works on the text of the path alone.
- **Does the server wait?** No. One more replacement in a short text.
- **Layer and authority.** No new authority. An existing rule is applied to both ways of writing a path. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer answers for its own files with the same rule. Nothing is sent to another computer. The rule does not ask who reads: it is the same for the owner, a member and a guest, as before.
- **External surfaces.** No route, page, setting or message is added or removed.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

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

## Framework generality

The routes belong to the server. They are the same for every program a session runs in.
