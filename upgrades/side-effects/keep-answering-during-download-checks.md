# Instar can keep answering while Chrome’s download folder is slow to open: side effects

**Change class:** correction — corrects: observed: the server stopped answering for minutes after startup and could block on a download folder read — surface: browser care on macOS

Tier 1. Runtime file: src/core/BrowserCareProbes.ts and the design document docs/specs/machine-self-maintenance.md with its plain summary. Test file: tests/e2e/machine-maintenance-lifecycle.test.ts, tests/unit/machine-maintenance-browser-care.test.ts and tests/unit/machine-maintenance-watch-only.test.ts.

- **Harm removed.** Instar stopped answering for minutes after startup. A download folder read held up by macOS was very probably the cause of the two standstills, but that was not proven. The server itself used to list the folder and read file times before it could answer other requests.
- **Smallest change.** A separate process lists the folder and checks when unfinished downloads last changed. After five seconds the server stops waiting, asks the system to end that reader and keeps the browser open. It skips that folder for an hour.
- **Left out on purpose.** The server still reads the Chrome profile’s Preferences file itself before the timer starts. macOS can still ask whether Instar may read the folder, and can ask again after an hour; Instar no longer waits for that answer. The rules for keeping a browser open and the behavior on Windows and Linux stay the same.
- **Over-block and under-block.** An idle browser can stay open for an extra hour if a busy computer delays an otherwise healthy reader.
- **Failure.** A failed launch, unreadable folder, failed file lookup or invalid answer keeps the browser open. A missing folder counts as no active download.
- **Does the server wait?** The server sets a five-second timer after starting the reader. Only a timeout delays the next attempt for that folder.
- **Layer and authority.** The reader reports whether a download looks active. The existing browser care checks still decide whether to ask Chrome to quit. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each running server remembers timeouts locally by folder path. Profiles using that path share the wait.
- **External surfaces.** The existing maintenance report can show download-unreadable as the reason of a browser in its list; its two counters of kept tabs do not count it. No setting, route or notice is added.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation wherever browser care is enabled on macOS

## Seen before

- **Searched:** The browser care sweep, its download check and the maintenance source rules.
- **Found:** The sweep already keeps a browser open when the download check cannot answer.
- **Difference:** The folder read can now reach that outcome even when macOS never returns an answer.

## Constitution check

One completed run, 113 standards, 2 possible points, answered here. Both concern the same rule about fixed limits.

- **Is five seconds too short for a folder that only needs six?** Nothing is lost when the limit is reached. The browser simply stays open, which is also the answer for every other unclear result. In the reviewer's trial a healthy folder answered in 30 thousandths of a second, so five seconds leaves a wide margin. The limit bounds how long one check may hold up the rest of a cleanup pass. It decides nothing about closing a browser.
- **Why wait a whole hour before the same folder is asked again?** A read that macOS holds can leave its reader behind until the system lets go. Trying again at every pass could pile up such readers. One attempt an hour keeps that to a small number, and it never ends for good: the next check after the hour tries again, and a restart clears the wait. Asking a model when to retry would cost more than the browser that stays open a little longer.

## Framework generality

The macOS server runs the same check for every agent framework.
