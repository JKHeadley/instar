# Side-Effects Review — On a busy Mac the server starts in the class for applications

**Version / slug:** `group-on-a-busy-mac-the-server-starts-as-an-application`

**Change class:** correction — corrects: observed: on 26 and 27 December 2026 the server on a busy Mac stood still 803 times in 24 hours, 24 minutes in all, and computed in only 18 percent of that time — surface: src/lifeline/ServerSupervisor.ts, the start of the server

## Three questions

1. **Harm removed, and how often:** on a busy Mac the server stood still 803 times between 26 December 2026, 11:13, and 27 December, 11:13, together about 24 minutes (Pacific time). While it stands still, no conversation gets an answer. It computed in only 18 percent of that time; the rest it waited.
2. **Smallest change:** the lifeline puts macOS's own program `taskpolicy -a` in front of the line that starts the server. One file, and two lines so that /health names the class.
3. **Left out on purpose:** no setting, no native file, no change for the programs the server starts, and no change to the hand start in a terminal, which is not how a running agent starts its server.

## What is known and what is inferred

- Known: the manual of `taskpolicy` says that children inherit the policy. For `-a` the opposite was measured, by two people on two machines: programs the server starts keep the ordinary priority. The unit case on macOS holds this fast.
- Known: the start line comes from the lifeline. Where only the server restarts and an older lifeline keeps running, the server starts as before and /health names no class.
- Known: that the waiting comes from the queue for the processor is measured on a stand-in program, not yet on the running server. The first full day after the installation shows it; if the time does not fall, the change is taken back.
- Known: the time in which the server itself computes, or waits for the disk, does not get shorter by this.
- Known: under load the server's main thread now goes before other work of the same user on one processor core.
- Known: a server started by hand with `instar server start` in a terminal keeps the ordinary priority; /health then names no class.

## What changes

- `src/lifeline/ServerSupervisor.ts`: before each start on macOS the lifeline tries `/usr/sbin/taskpolicy -a` on a harmless program. If that works, the server is started through it; if not, the start line is the one of before and the log says why. The server gets a variable that names the class.
- `src/server/routes.ts`: /health shows that class to a caller who is signed in.
- `tests/unit/supervisor-crashlog-append.test.ts`: four cases for the start line, one of them with the real program of macOS.
- `tests/e2e/listen-early-boot-lifecycle.test.ts`: one case for /health.

## 1. Over-block

None. The server is started in every case; the trial of the macOS program only chooses between two start lines.

## 2. Under-block

If macOS accepts the call but ignores it, /health says "application" although nothing is gained. The unit case on macOS would notice that, because it reads the priority of the started program.

## 3. Level-of-abstraction fit

At the one place that writes the server's start line. The type in the launch entry is the more natural place and was set on 11 December 2026, but it does not reach the server, because the lifeline starts it inside tmux.

## 4. Signal vs authority compliance

None. It decides nothing about messages, sessions or rights.

## 4b. Judgment-point check

None: whether the program of macOS works is a fact, tried once before each start, with a limit of five seconds.

## 5. Interactions

The process number, the exit code, the environment and the command line stay as they were, because the macOS program replaces itself by the server. The writing of the error log behind the line is unchanged.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

No visible change in the app or the dashboard.

## Self-action
none new. It runs when the lifeline starts the server, as before.

## Simplest robust route
simplestRobustRoute: Required outcome: on a busy Mac the server's main thread gets a processor when it wants one, and what the server starts stays in the ordinary class. The type in the launch entry is out: it does not reach the server. The tiers of the same macOS program are out: measured, they changed nothing. A native file with the call for one thread works as well, but it would add a part to every release. Failure prevented: all conversations standing still while the server waits. Guard: four unit cases, one on the real macOS program, and one case on /health.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine decides for its own server at its own start. On Linux and Windows the start line is unchanged. Nothing is stored or exchanged; /health of each machine names its own class.

## Team posture
Who may see: the class stands in /health only for a caller who is signed in. Who may act: unchanged, nobody sets it.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the start of the server in the lifeline, the launch entry, earlier changes to the process type, and every place that calls the macOS program
- **Found:** the launch entry became Interactive on 11 December 2026, and the test runs got the performance cores on 11 November 2026
- **Differs:** those two set the type of a job of the system; the server is started inside tmux and gets neither.

## Constitution check

One run on 27 December 2026, 11:42 Pacific, complete: 113 standards read, three possible violations, each looked at by the author.

- Bug-Fix Evidence Bar: the title said the server "no longer queues", although this is measured on a stand-in and not yet on the running server. Right. Title, commit line and release note were changed after this run and now say only what is done; the first full day after the installation is counted, and the change is taken back if the waiting does not fall.
- Verify the State, Not Its Symbol: /health names the class the server was started in, not a reading of its priority. True, and the text says so. macOS raises and lowers the number all the time, so one reading would say less. The unit case on macOS reads the real priority.
- Judgment Within Floors: the trial of the macOS program has a fixed limit of five seconds. Kept. On a busy Mac forty trials took a few thousandths of a second each. If one ever takes longer, the server starts as before and the next start tries again.

## Second-pass review

**Reviewer:** Safe Build Updates (non-author): PASS on the code, 27 December 2026, 11:44 Pacific, head e28fd0a1, no objection. Read: code and tests, not run by the reader. The command line, the parent program and the writing of the error log stay as an installation expects them, and the test uses the supervisor's own line.
