# The project summary says when work is waiting: side effects

**Change class:** correction — corrects: observed: a project waiting for a measurement could read as moving — surface: project summary and Work page

Tier 1. Runtime file: src/commands/server.ts, src/core/ChiefOfStaffLoop.ts, src/core/projectStateWords.ts and src/server/workProjectsRoutes.ts. Test file: tests/e2e/chief-of-staff-alive.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/cos-measured-loop.test.ts and tests/unit/work-projects-quiet-stalled.test.ts.

- **Harm removed.** A project could appear to be moving while all its steps were on hold or only a measurement was due.
- **Smallest change.** Use the same wait labels on the Work page and in the project summary. Put work ahead of these waits and mark which rows count as moving.
- **Left out on purpose.** The verdict and every restart stay as they are. Only the words, the order and which rows count as moving change.
- **Over-block and under-block.** An open automatic check keeps a measurement alone from making the project look held.
- **Failure.** The summary can report an unreadable check separately from incomplete evidence or lack of verified progress.
- **Does the server wait?** This adds no delay. A wait with no readable date can still show its reason.
- **Layer and authority.** The display does not decide whether to restart work or ask a question. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The summary formats dates in the configured time zone and falls back to local time.
- **External surfaces.** The project summary adds stateWords, activity and progressWords. The Work page keeps its existing state field. Both lists put moving work before waits. Beyond that their orders are their own.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** The Work route and the project summary both read project checks.
- **Found:** Work already described held steps and dated waits.
- **Difference:** The summary now shares those words and both views recognize pending measurements.

## Constitution check

One completed run on 1 January 2027 at 09:33 Pacific, 113 standards, one possible point, answered.

- **Can a dated wait of the agents hide a decision the person still owes (Verify the State, Not Its Symbol)?** Only the short status line names one of the two waits, and it names the same one as before this change. The sign that a project needs the person is taken from the recorded wait itself and not from that line. So the row stays marked as needing them, and its place and its question stay as they are. This change only brings the same line to the summary that agents read.

## Framework generality

The server prepares the same labels regardless of the framework running the project.
