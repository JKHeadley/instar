# A project moves only by its own work, and an owner can say which projects are started again: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 projects nobody had written in for weeks read Moving on the Work page, because every merge in a linked repository counted as their own progress. — surface: the page says Quiet or Stalled since the last message, and an owner can name the projects that may be started again.

Tier 1. Runtime file: src/commands/server.ts, src/core/ChiefOfStaffEvidence.ts, src/core/ChiefOfStaffLoop.ts, src/core/types.ts, src/server/workProjectsRoutes.ts. Test file: tests/unit/ChiefOfStaffEvidence.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/chief-of-staff-loop-wiring.test.ts, tests/unit/work-projects-quiet-stalled.test.ts, tests/e2e/work-door-project-rows-alive.test.ts.

- **Harm removed.** On the Work page projects without a word for weeks read Moving, or Quiet since yesterday. A project linked to a repository without a branch of its own was credited with everybody's merges there, so a stuck one could never read Stalled. A check that found nothing new repeated the last verdict. Read in the last seven checks of the projects of that kind on 26 December 2026. The same loop starts work again for every tracked project, also for one its owner has put aside without pausing it.
- **Smallest change.** Merges are asked per linked branch. A Moving that was only carried forward is settled by the code that already settles Unknown, and the words name the last message. One optional list names the projects the loop may start again.
- **Left out on purpose.** No verdict, stored record or weekly limit changes, no page file, no route and no migration. The list is not set by the update. A project in which only its checklist shows progress is judged by that checklist, as before.
- **Over-block and under-block.** A project that is worked on in a branch nobody linked can read Quiet or Stalled although work goes on. Linking the branch or naming the pull request in the done list cures it.
- **Failure.** If the merges of a branch cannot be read, the check counts as unread, as before, and never as no progress. If the last message is not known, the date of the checks is used. A list with unreadable entries keeps the readable ones; a value that is no list counts as not set.
- **Does the server wait?** One question to the code host per linked branch instead of one per repository, kept for the length of a round as before. The last message is read from a list in memory. Nobody waits for either.
- **Layer and authority.** With the new list the loop decides less by itself: it starts work only for named projects or for one its owner resumed or reopened. Not set, nothing changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer reads the last message from its own log. If another computer serves the conversation, that date counts as not known and the page keeps the date of the checks, as before.
- **External surfaces.** The Work page and the answers behind it show other words and dates. The first check after the update still counts as new evidence, because one item is gone from it; the second one settles the state.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** every place that decides what state a project shows, and the two places where the loop starts work again.
- **Found:** one count of merges per repository, one verdict repeated without new evidence, and no way to say which projects may be started.
- **Changed:** the count, the repeated verdict and one list. The words come from the function that already had them.

## Constitution check

One completed run, 113 standards, eight possible points, answered here; the code stays.

- **Verify the state, the first check after the update:** right as a note. The item for a repository without a branch is gone from the evidence, so the first check differs from the one before and counts as news once. The second check settles the state. Asking a project for an update twice brings that forward.
- **Verify the state, work on an unlinked branch:** nobody can tell from the repository which project such work belongs to. Counting everybody's merges was the fault. A linked branch, a pull request named in the done list, or a message in the conversation shows the work.
- **A multi-machine entity:** the log of messages is kept by the computer that serves the conversation. Where another computer serves it now, this one says that it does not know, and uses the date of its own checks, as before this change. No wrong day is shown.
- **Judgment within floors, the weekly limit:** the limit and the parking are older and unchanged. With a list the loop starts less often, never more.
- **Judgment within floors, the days until Stalled:** the number of days is older and unchanged, and it is only a word on the page. Whether work is started again is still decided by the check that judges the project, not by these days.
- **No manual work:** the list exists only where an owner wants some projects left alone. The page shows a stalled project outside the list as stalled the whole time, and an owner who resumes it needs no entry. Asking about each of them again is what the owner did not want.
- **An agent serves a team:** the list is part of the agent's own settings, behind the same access as the switch of this loop. It gives nobody a right over a project; it only makes the loop start less.
- **Proof in the live channel, and the simplest route:** the words were tried on real records without writing; the running page is looked at after the installation. Pausing the projects instead was weighed: a pause ends the checks as well, so the page could no longer say how they are, and each pause would stand in the record as a decision the owner did not take.

## Framework generality

A state on the page must rest on something the project itself did. What another project did in the same repository is no evidence.
