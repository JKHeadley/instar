# Side-Effects Review — The server no longer stands still while it waits for the process list

**Version / slug:** `group-the-server-does-not-wait-for-the-process-list`

**Change class:** correction — corrects: observed: on 27 December 2026, from 13:23 to 18:40, the server stood still 48 times for a quarter of a second or more, 36.6 seconds together, while it waited for the list of running programs — surface: agent server, regular checks of the running sessions

## Three questions

1. **Harm removed, and how often:** the whole server stands still while it waits for the list of running programs. From 13:23 to 18:40 on 27 December 2026 that happened 48 times for a quarter of a second or more, 36.6 seconds together, the longest 4.4 seconds. In one of those minutes a chat list took 3.5 seconds.
2. **Smallest change:** the two regular checks of all sessions first ask for that list without waiting in place, by a way that exists already. The questions after it find the answer. No new setting.
3. **Left out on purpose:** the other places that still wait for the same list, because they ask rarely, and the short questions to the terminal program in the same two checks.

## What is known and what is inferred

- Known: on a busy Mac the program `ps` queues for the processor like any other, also when the server itself is preferred. Its answer took up to 4.4 seconds.
- Known: the copy of the list counts as new for two seconds from the moment it arrives. Until now it counted from the moment it was asked for, so a slow answer was already too old when it came.
- Known by one trial on a real Mac: the old way held the server for 384 ms. The new way took 366 ms, and the longest standstill in it was 46 ms.
- Not measured: the effect over a full day. It is counted for two days after the installation.

## What changes

- `src/core/SessionManager.ts`: a new method `warmProcessTable` reads the list without blocking, anew when the copy is older than one second. A list read that way counts from its arrival.
- `src/monitoring/SessionReaper.ts` and `src/monitoring/StaleSessionBackstop.ts`: they await it before each session.
- `src/commands/server.ts`: hands the method to both.

## 1. Over-block

None.

## 2. Under-block

When `ps` itself answers slowly, the list can be older than before by the time it took to answer, at most five seconds. The checks that use it look at a session over many minutes before anything is ended.

## 3. Level-of-abstraction fit

In the two passes that ask, before each session, at the point where they already let other work run.

## 4. Signal vs authority compliance

No permission is touched. Which sessions may be ended, and by whom, is unchanged.

## 4b. Judgment-point check

None.

## 5. Interactions

When the list cannot be read, nothing is remembered, and the checks ask themselves as before. An unreadable list still counts as "still working", so no session is ended because of it. The wait stands before a session is judged, never between a decision and its execution.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Nothing to do and nothing to set. The server answers during these checks.

## 6c. Delight the user

Pages open without a pause while the agent looks after its sessions.

## Self-action
none new. The two checks run as often as before and end the same sessions by the same rules.

## Simplest robust route
simplestRobustRoute: Required outcome: the server goes on answering while the list is read. Making the two checks rarer is out: a session that hangs would be noticed later. Failure prevented: a page or a message that waits seconds for a routine check. Guard: tests hold that both checks ask first, that a slow answer still counts, and that a failed one changes nothing.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine reads its own list of programs. Reason: machine-local by nature, since the list describes only the machine it was read on.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every caller of the blocking read and of the shared one
- **Found:** a shared read without blocking, with its copy handed to the blocking callers; only the two regular passes ask often
- **Differs:** until now nothing made sure that the copy was there when these passes asked.

## Constitution check

one run on 27 December 2026 at 18:45, completed, 4 notes. Two were right and led to a correction: after a slow answer a fresh list was asked for again for each further session, and the test of the wiring looked at too long a stretch of code. One names a known limit: when the list cannot be read without blocking, the checks ask as they did before, so a pause is then still possible. One asked who measures the effect: the same count is due from the author two days after the installation. The corrected text was not checked again.

## Second-pass review

**Reviewer:** No Security Stalls, 27 December 2026, on head f56f387a: VERDICT: PASS. The code was read, not run. The two regular passes ask for the list without blocking before each session; an unreadable list never means that a process is gone; which sessions are ended is unchanged.
