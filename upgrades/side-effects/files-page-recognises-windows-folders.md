# The files page recognises its folders with Windows paths: side effects

**Change class:** correction — corrects: observed: on 1 January 2027 a trial with the path rules of Windows found that the default folder setting of the files page was not recognised as the whole project — surface: the files page of the dashboard

Tier 1. Runtime file: src/server/fileRoutes.ts. Test file: tests/unit/fileRoutes-link-allowed-paths.test.ts, tests/e2e/files-never-serve-key-material-alive.test.ts and the helper tests/helpers/windowsPaths.ts.

- **Harm removed.** The files page has a setting that names the folders it may show. The default means the whole project. With the path rules of Windows the server did not recognise that setting, so the page would list no folder and open no file there. A trial of the routes with those rules showed it on 1 January 2027. Nobody is known to have been affected.
- **Smallest change.** One function writes a path the way the setting is written, and one asks whether it lies in an allowed folder. The tests before and after links are followed, the first list and the start of the search use them. With the path rules of Windows a request that holds a colon is refused first, because Windows reserves that sign in file names.
- **Left out on purpose.** Editing. With the path rules of Windows a file opens to be read, and the page offers no editor, as today. Every other refusal stays. The setting itself, the page and the answers of the routes are unchanged.
- **Over-block and under-block.** None is added. On macOS and Linux every pair of setting and path that was tried answers as before. With the path rules of Windows less is refused, as the setting says; a request with a colon is refused, and no ordinary file there can have one.
- **Failure.** The functions work on text alone and have no new way to fail. A setting that names nothing in the project admits nothing, as before.
- **Does the server wait?** No. A few replacements in short texts.
- **Layer and authority.** No new authority. The setting of the owner is read the same way on every system. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer answers for its own files. Nothing is sent to another computer and nothing is stored.
- **External surfaces.** No route, page, setting or message is added or removed. On Windows routes that refused an allowed path now answer it.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

## Seen before

- **Searched:** every place in the file routes that compares a path with the folder setting, and the tests and the spec of that setting.
- **Found:** the link route once had its own copy of this rule, and the copy did not know the default setting either. That was repaired by sharing one check. The check after links, the first list and the search still spelled the rule on their own.
- **Differs:** here the separator of the operating system is the cause, and the remaining spellings now share one function too.

## Constitution check

One completed run on the constitutional record on 1 January 2027 at 08:44 Pacific, 113 standards, 0 possible points, all answered here:

- **An earlier run on the same day** named the rule that a feature is proven in front of its user. That was right. The words for the user had said that the page can show the project on Windows. They now say what was tried: the path rules of Windows, on the routes of a running server. The look on a real Windows computer has an owner and a date in part 3.

## Framework generality

The routes belong to the server. They are the same for every program a session runs in.
