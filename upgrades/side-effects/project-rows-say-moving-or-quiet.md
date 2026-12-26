# Every project row says whether it is moving or quiet, and which ones the owner started again: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 most rows of the Work page said only that a project was recorded and not checked, two busy projects read as quiet since a few minutes, and cards held back on purpose were counted as cards that could not be handed over — surface: every project row says Moving or Quiet since a day from the last thing that happened, the day of a restart by the owner stands beside it, and quiet cards leave that count.

Tier 1. Runtime file: src/core/ChiefOfStaffLoop.ts, src/core/WorkBoardPickupController.ts, src/core/types.ts, src/server/routes.ts, src/server/workProjectsRoutes.ts. Test file: tests/unit/work-projects-quiet-stalled.test.ts, tests/unit/work-projects-read.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/agent-work-cards-runtime.test.ts, tests/unit/WorkBoardPickupController.test.ts, tests/unit/console-project-rows.test.ts, tests/e2e/project-roster-inventory-alive.test.ts.

- **Harm removed.** On the Work page most projects said only "Recorded as active, no progress check", those that were just started again and those that rest alike, so the page did not answer which ones are running. A busy project whose last message was a minute old read "Quiet since 5:59 AM". And the first screen said that two cards could not be handed to the agent, although a brake holds them back on purpose. All seen on 26 December 2026, on most rows of the page.
- **Smallest change.** One rule for all rows, from the message log the server already keeps: something happened within the last day means Moving, later it is Quiet since that day. The day of a restart stands in the setting that already names those projects. Quiet cards are left out of the count.
- **Left out on purpose.** A check by a model, a new store, route, setting or page file. Stalled, waiting, paused and done keep their rules. A last message that is not known here is said to be unknown and never called quiet.
- **Over-block and under-block.** The last message decides first; what a check saw counts only for a project with checks whose last message is not known. A message counts whoever wrote it, so a project in which only a status line was posted reads Moving for a day; the read says that it goes by the last message. Work without any message in the chat reads Quiet when nothing checks the project. A conversation another computer serves reads as unknown here. A tracked project that is behind keeps Stalled, which is decided first.
- **Failure.** If the log cannot answer, the row says that the last message is not known. While the log is still being read after a start, the same words stand there for a moment.
- **Does the server wait?** No. The newest entry of a topic comes from memory; the log is never read inside the request.
- **Layer and authority.** Only what is shown changes. Nothing is closed, moved or decided. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This computer's log counts only while no other computer serves the conversation. Otherwise the row says that the last message is not known here.
- **External surfaces.** The Work page and the same read in the apps show words they already know. Only the owner gets them; a team member gets an empty list, as before.
- **Rollback.** Take the days out of the restart list first, then revert the commit. An older version would not recognise an entry with a day and would not restart that project by itself.

## Seen before

- **Searched:** what decides the state of a tracked project, every reader of the words for an unchecked one, every reader of the restart list, and the count behind the line about cards.
- **Found:** the tracked projects already go by the last message in their chat, read from the same log; the unchecked ones had no state. The count took a brake that works as meant for a failure.
- **Changed:** both kinds of project use one rule, and the count asks for the state of the card. No second source was built.

## Constitution check

One completed run, three possible points, answered here; the code stays.

- **Verify the state, not its symbol:** right as a limit. For a project without progress checks "Moving" says that something was written in its chat within a day, not that work was measured. The read hands over that sentence with the row, and showing it in the opened row is a change of its own to the page. A project with a done list is still judged by its checks: waiting, stalled and done are decided first. A judgment about each project by a model was left out on purpose; the way to a measured state is a done list.
- **A multi-machine entity:** the row says that the last message is not known here when another computer serves the conversation. The reason: this computer's log can then lack the newest messages, and an old one would make a busy project look quiet. The tracked projects follow the same rule today. Sharing the time of the last message between computers would be a new exchange and belongs in a change of its own.
- **An agent serves a team:** right that a team member gets an empty list. That is older than this change and is not touched by it. Which projects a member may see is a decision about access and belongs in a change of its own.

## Framework generality

A list of projects says for each one what is known, from one rule, and says so where nothing is known. It works for any agent framework, because it reads the message log and no session.
