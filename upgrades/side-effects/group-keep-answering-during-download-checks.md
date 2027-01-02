- **Harm:** Instar stopped answering for minutes after startup. A download folder read held up by macOS was very probably the cause of the two standstills, but that was not proven. The server itself used to list the folder and read file times before it could answer other requests.
- **Smallest change:** A separate process lists the folder and checks when unfinished downloads last changed. After five seconds the server stops waiting, asks the system to end that reader and keeps the browser open. It skips that folder for an hour.
- **Left out on purpose:** The server still reads the Chrome profile’s Preferences file itself before the timer starts. macOS can still ask whether Instar may read the folder, and can ask again after an hour; Instar no longer waits for that answer. The rules for keeping a browser open and the behavior on Windows and Linux stay the same.

# Side-Effects Review — Group: instar can keep answering while Chrome’s download folder is slow to open

**Version / slug:** `group-keep-answering-during-download-checks`

**Change class:** correction — corrects: observed: the server stopped answering for minutes after startup and could block on a download folder read — surface: browser care on macOS

## Summary of the change

The server passes the folder path and time limit for recent changes as arguments to a fixed reader. It accepts only a clean exit with exactly 0 or 1. Its own timer can end the wait even if the reader never exits.

## Composition

The single member is upgrades/side-effects/keep-answering-during-download-checks.md, with its plain record upgrades/side-effects/keep-answering-during-download-checks.eli16.md and its release fragment upgrades/next/keep-answering-during-download-checks.md.

## Decision-point inventory

A .crdownload file modified less than five minutes before the check counts as active. An unknown result keeps the browser open. A negative result lets the remaining checks continue.

## 1. Over-block

A timeout keeps browsers using that folder open even if the folder becomes readable a moment later.

## 2. Under-block

A missing folder still counts as empty. If the profile preferences cannot be read, the check still uses the default Downloads folder.

## 3. Level-of-abstraction fit

Simplest sound route: Moving the folder read into its own process leaves the server and its shared file workers free to handle other requests.

## Framework generality

The macOS server runs the same check for every agent framework.

## 4. Signal and authority

The reader reports whether a download looks active. The existing browser care checks still decide whether to ask Chrome to quit. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model makes a new decision. The server treats a timeout as an unknown result and keeps the browser open.

## 5. Interactions

The timeout closes the output pipe and requests that only the reader be stopped. The server does not wait for confirmation. The source check requires the fixed reader text and its launch and stop instructions exactly once each.

## 6. External surfaces

The existing maintenance report can show download-unreadable as the reason of a browser in its list; its two counters of kept tabs do not count it. No setting, route or notice is added.

## 6b. Operator-surface quality

The existing maintenance report uses the same reason when a folder cannot be read. There is no new screen, button or request for a decision.

## 6c. Delight the user

People can still get replies during a slow folder read. The browser stays open when the check times out.

- Screenshots: no visible change to any page or control.

## 7. Multi-machine posture

Each running server remembers timeouts locally by folder path. Profiles using that path share the wait.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A delayed folder read can postpone browser cleanup while Instar continues answering other requests. Without the change, the check reads directly and ignores the substitute reader. It misses a launch failure, a reader that never finishes, the retry after an hour and a malformed answer. The source check also fails because the expected reader program, launch and stop instructions are absent.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No separate retry is scheduled. The next eligible check after an hour can try again. The operating system may still be holding an earlier reader.

## Evidence pointers

tests/e2e/machine-maintenance-lifecycle.test.ts, tests/unit/machine-maintenance-browser-care.test.ts and tests/unit/machine-maintenance-watch-only.test.ts. Without the change, the check reads directly and ignores the substitute reader. It misses a launch failure, a reader that never finishes, the retry after an hour and a malformed answer. The source check also fails because the expected reader program, launch and stop instructions are absent.

## Seen before

- **Searched:** The browser care sweep, its download check and the maintenance source rules.
- **Found:** The sweep already keeps a browser open when the download check cannot answer.
- **Difference:** The folder read can now reach that outcome even when macOS never returns an answer.

## Constitution check

One completed run, 113 standards, 2 possible points, answered here. Both concern the same rule about fixed limits.

- **Is five seconds too short for a folder that only needs six?** Nothing is lost when the limit is reached. The browser simply stays open, which is also the answer for every other unclear result. In the reviewer's trial a healthy folder answered in 30 thousandths of a second, so five seconds leaves a wide margin. The limit bounds how long one check may hold up the rest of a cleanup pass. It decides nothing about closing a browser.
- **Why wait a whole hour before the same folder is asked again?** A read that macOS holds can leave its reader behind until the system lets go. Trying again at every pass could pile up such readers. One attempt an hour keeps that to a small number, and it never ends for good: the next check after the hour tries again, and a restart clears the wait. Asking a model when to retry would cost more than the browser that stays open a little longer.

## Second-pass review

**Reviewer:** Machine Stewardship, another session than the builder.

**Verdict:** PASS on the code on 1 January 2027 (messages b71b8e5a and 53b96061).

1. The server no longer lists the download folder itself. One small reader does it, and the server stops waiting after five seconds whether or not the reader ends.
2. Every unclear result keeps the browser open: a failed start, a timeout, an unreadable folder or an answer that is not exactly 0 or 1.
3. The reviewer asked for one change: a folder that timed out was to stay skipped until the next start, now it is an hour. Other folders are still checked.
4. The rule that maintenance probes start and end no process stays. Three exact pieces are allowed once each: the start of this reader, its stop and its whole fixed program text.
5. The server still reads the Preferences file of the Chrome profile itself. The reviewer accepted that, because that file lies in a folder of Instar's own.
6. The reviewer read the source and did not run the tests. The results stand in the evidence.
