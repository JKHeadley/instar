- **Harm:** On the Work page projects without a word for weeks read Moving, or Quiet since yesterday. A project linked to a repository without a branch of its own was credited with everybody's merges there, so a stuck one could never read Stalled. A check that found nothing new repeated the last verdict. Read in the last seven checks of the projects of that kind on 26 December 2026. The same loop starts work again for every tracked project, also for one its owner has put aside without pausing it.
- **Smallest change:** Merges are asked per linked branch. A Moving that was only carried forward is settled by the code that already settles Unknown, and the words name the last message. One optional list names the projects the loop may start again.
- **Left out on purpose:** No verdict, stored record or weekly limit changes, no page file, no route and no migration. The list is not set by the update. A project in which only its checklist shows progress is judged by that checklist, as before.

# Side-Effects Review — Group: a project moves only by its own work, and an owner can say which projects are started again

**Version / slug:** `group-project-moves-only-by-its-own-work`

**Change class:** correction — corrects: observed: on 26 December 2026 projects nobody had written in for weeks read Moving on the Work page, because every merge in a linked repository counted as their own progress. — surface: the page says Quiet or Stalled since the last message, and an owner can name the projects that may be started again.

## Summary of the change

mergedPrsListed asks per repository and head branch; a repository without a branch adds no item. settleState treats a carried-forward moving (no evidence since the last check, nothing measuring) like unknown and names lastMessageAt. mayRestart guards the two claims of the loop and the two questions to the owner; null means every tracked project. An owner resume or reopening passes without an entry.

## Composition

The single member is upgrades/side-effects/project-moves-only-by-its-own-work.md, with its plain record upgrades/side-effects/project-moves-only-by-its-own-work.eli16.md and its release fragment upgrades/next/project-moves-only-by-its-own-work.md.

## Decision-point inventory

The merges are asked per branch and not filtered afterwards, because a busy repository has more than fifty merges between two checks and an own one would fall off the end. A parked project stays parked in the summary that other parts read before they wake a session, also when it is not on the list.

## 1. Over-block

With a list, a stalled project the owner forgot to name stays stalled until somebody adds it. The page shows it as stalled the whole time.

## 2. Under-block

Other parts that wake sessions by their own lists do not ask this one.

## 3. Level-of-abstraction fit

Simplest sound route: The count is corrected where it is made, the words where they are made, and the list is asked at the two places that start work.

## Framework generality

A state on the page must rest on something the project itself did. What another project did in the same repository is no evidence.

## 4. Signal and authority

With the new list the loop decides less by itself: it starts work only for named projects or for one its owner resumed or reopened. Not set, nothing changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No new judgment and no model call. The words are settled by dates.

## 5. Interactions

The weekly limit and the parking after several starts stay. The part that wakes sessions by a project plan reads the same summary as before.

## 6. External surfaces

The Work page and the answers behind it show other words and dates. The first check after the update still counts as new evidence, because one item is gone from it; the second one settles the state.

## 7. Multi-machine posture

Each computer reads the last message from its own log. If another computer serves the conversation, that date counts as not known and the page keeps the date of the checks, as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The page rests on a project's own work, in the tests and in a trial on real records. How it reads on the running page is looked at after the installation. Tried on the real records of 26 December 2026 without writing anything: no project that is stalled changes its state, and two that read Quiet since yesterday name their true day.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop and no new timer. The existing loop can only start less than before.

## Evidence pointers

tests/unit/ChiefOfStaffEvidence.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/chief-of-staff-loop-wiring.test.ts, tests/unit/work-projects-quiet-stalled.test.ts, tests/e2e/work-door-project-rows-alive.test.ts. Tried on the real records of 26 December 2026 without writing anything: no project that is stalled changes its state, and two that read Quiet since yesterday name their true day.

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

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. No Security Stalls read the code independently and asked for the changes named in points 3 and 4.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. Merges are asked with the linked branch. An answer that cannot be read stays unknown and never becomes no progress. A repository without a branch adds no item, so it does not read as a failed check.
2. A Moving is settled only if the newest check found nothing since the one before, nothing is being measured and no reason for waiting was recorded. The limit of days takes the newer of the last message and the last evidence, so a project with a fresh message is never called stalled.
3. Both places where the loop starts work ask the list, and both questions to the owner do. The second refuted done claim and the parked question were missing at first.
4. A parked project stays parked in the summary, because another part asks it before waking a session.
5. The date is taken from this computer's log only if no other computer serves the conversation. This was my question; the log can miss messages otherwise.
6. Limits: a project worked on in an unlinked branch can read stalled. Parts that wake sessions by their own lists do not ask this one.
