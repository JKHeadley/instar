- **Harm:** On the Work page most projects said only "Recorded as active, no progress check", those that were just started again and those that rest alike, so the page did not answer which ones are running. A busy project whose last message was a minute old read "Quiet since 5:59 AM". And the first screen said that two cards could not be handed to the agent, although a brake holds them back on purpose. All seen on 26 December 2026, on most rows of the page.
- **Smallest change:** One rule for all rows, from the message log the server already keeps: something happened within the last day means Moving, later it is Quiet since that day. The day of a restart stands in the setting that already names those projects. Quiet cards are left out of the count.
- **Left out on purpose:** A check by a model, a new store, route, setting or page file. Stalled, waiting, paused and done keep their rules. A last message that is not known here is said to be unknown and never called quiet.

# Side-Effects Review — Group: every project row says whether it is moving or quiet, and which ones the owner started again

**Version / slug:** `group-project-rows-say-moving-or-quiet`

**Change class:** correction — corrects: observed: on 26 December 2026 most rows of the Work page said only that a project was recorded and not checked, two busy projects read as quiet since a few minutes, and cards held back on purpose were counted as cards that could not be handed over — surface: every project row says Moving or Quiet since a day from the last thing that happened, the day of a restart by the owner stands beside it, and quiet cards leave that count.

## Summary of the change

composeProjects gives a project without checks the state of its last message, which readRegistryTopics takes from the topic log, and settleState uses the same rule for a tracked one after Stalled is decided. clampLoopConfig splits the restart list into keys and days, and the state words carry the day. The pickup count leaves out quiet cards.

## Composition

The single member is upgrades/side-effects/project-rows-say-moving-or-quiet.md, with its plain record upgrades/side-effects/project-rows-say-moving-or-quiet.eli16.md and its release fragment upgrades/next/project-rows-say-moving-or-quiet.md.

## Decision-point inventory

One day is the limit, because the owner asks what is running today; the stalled rule keeps its own, longer limits. Unknown is never turned into quiet, because quiet is a statement about the project and unknown is one about this computer.

## 1. Over-block

The last message decides first; what a check saw counts only for a project with checks whose last message is not known. A message counts whoever wrote it, so a project in which only a status line was posted reads Moving for a day; the read says that it goes by the last message. Work without any message in the chat reads Quiet when nothing checks the project. A conversation another computer serves reads as unknown here. A tracked project that is behind keeps Stalled, which is decided first.

## 2. Under-block

A project whose work leaves no message reads Quiet too early. The cure is the message, or a done list that is checked, not a guess by this read.

## 3. Level-of-abstraction fit

Simplest sound route: The state is made where the row is made, for both kinds of project in one function.

## Framework generality

A list of projects says for each one what is known, from one rule, and says so where nothing is known. It works for any agent framework, because it reads the message log and no session.

## 4. Signal and authority

Only what is shown changes. Nothing is closed, moved or decided. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment and no model call.

## 5. Interactions

The restart rule compares the keys without the day, so the list works as before. The conversation tree keeps names only. Handing over, holding and closing cards work as before; only the number of failed hand-overs leaves out quiet cards.

## 6. External surfaces

The Work page and the same read in the apps show words they already know. Only the owner gets them; a team member gets an empty list, as before.

## 7. Multi-machine posture

This computer's log counts only while no other computer serves the conversation. Otherwise the row says that the last message is not known here.

## 8. Rollback cost

Take the days out of the restart list, then revert the commit. No migration or state repair.

## Conclusion

The list answers which projects run and which rest. How it reads on the running page is looked at after the installation. Tests with invented projects: a row reads Moving up to one day and Quiet from then on, for projects with and without checks; an unknown, unreadable or failing last message is never called quiet; the day of a restart is shown until the project is paused or done, and a wrong date is ignored; an entry with a day still allows the restart it names; a quiet card is not counted as failed and a truly parked one still is. Through the running server a topic nobody checks reads Moving with the day of its restart.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

## Evidence pointers

tests/unit/work-projects-quiet-stalled.test.ts, tests/unit/work-projects-read.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/agent-work-cards-runtime.test.ts, tests/unit/WorkBoardPickupController.test.ts, tests/unit/console-project-rows.test.ts, tests/e2e/project-roster-inventory-alive.test.ts. Tests with invented projects: a row reads Moving up to one day and Quiet from then on, for projects with and without checks; an unknown, unreadable or failing last message is never called quiet; the day of a restart is shown until the project is paused or done, and a wrong date is ignored; an entry with a day still allows the restart it names; a quiet card is not counted as failed and a truly parked one still is. Through the running server a topic nobody checks reads Moving with the day of its restart.

## Seen before

- **Searched:** what decides the state of a tracked project, every reader of the words for an unchecked one, every reader of the restart list, and the count behind the line about cards.
- **Found:** the tracked projects already go by the last message in their chat, read from the same log; the unchecked ones had no state. The count took a brake that works as meant for a failure.
- **Changed:** both kinds of project use one rule, and the count asks for the state of the card. No second source was built.

## Constitution check

One completed run, three possible points, answered here; the code stays.

- **Verify the state, not its symbol:** right as a limit. For a project without progress checks "Moving" says that something was written in its chat within a day, not that work was measured. The read hands over that sentence with the row, and showing it in the opened row is a change of its own to the page. A project with a done list is still judged by its checks: waiting, stalled and done are decided first. A judgment about each project by a model was left out on purpose; the way to a measured state is a done list.
- **A multi-machine entity:** the row says that the last message is not known here when another computer serves the conversation. The reason: this computer's log can then lack the newest messages, and an old one would make a busy project look quiet. The tracked projects follow the same rule today. Sharing the time of the last message between computers would be a new exchange and belongs in a change of its own.
- **An agent serves a team:** right that a team member gets an empty list. That is older than this change and is not touched by it. Which projects a member may see is a decision about access and belongs in a change of its own.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the code.

**Verdict:** PASS on the code, on 26 December 2026, by reading, without a blocker. The proof is the run named in this record, not this reading.

1. The last message is read with the same owner rule and the same call as for tracked projects. One that is not known is said and never called quiet, and no row causes a slow read.
2. The restart list is split into keys and days in one place, so every restart decision still gets the plain keys. No list stays no list.
3. Stalled is still decided before Moving and Quiet, and an old wait reason no longer sticks to such a row.
4. Only a quiet card leaves the count of cards that could not be handed over.
5. One name in a new test was asked to become a neutral word; that is done.
6. One expected sentence in tests/unit/console-project-rows.test.ts follows the new words. The first joined run found it; that case had come to the main version after the reading.
