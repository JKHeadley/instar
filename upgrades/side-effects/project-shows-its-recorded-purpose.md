# A project without progress checks shows its recorded purpose, and finished cards of closed projects leave the loose ones: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 opened projects without a done list showed no purpose on the Work page, and two finished cards of projects their owner had closed stood under Cards in no project. — surface: an opened project shows the purpose its record holds, and a finished card of a project that is no longer listed is left to the board.

Tier 1. Runtime file: src/core/workFrontDoorsGraph.ts, src/server/workProjectsRoutes.ts. Test file: tests/unit/work-projects-read.test.ts, tests/e2e/project-roster-inventory-alive.test.ts.

- **Harm removed.** On the Work page a project without a done list shows its name and no purpose, although the purpose is written in its record. So nobody can read there what such a project is for or what its target is. And when an owner closes a project, its finished cards move to Cards in no project, as if they belonged nowhere. Both seen on 26 December 2026; two cards stood there from the hour of the closing.
- **Smallest change.** The purpose already stands in the project records that are read for the row. It is handed on in the field that was sent empty. A card that is done and belongs to a project that is not listed is not put among the loose ones.
- **Left out on purpose.** No new field, route, setting or page file. A project with a done list keeps the goal of that list. An open card of a project that is not listed stays visible.
- **Over-block and under-block.** While the tracked projects cannot be read, nothing is left out. When the project records cannot be read, a finished card of a project without a done list can be missing here; the page then says that it is incomplete, and the card stands on the board under Done. With several active records in one topic, the last one's purpose is shown.
- **Failure.** A record without a purpose, or with one that is no text, shows none, as before.
- **Does the server wait?** No. The text comes with the records that are read already, and the cards are sorted in the same loop as before.
- **Layer and authority.** Only what is shown changes. Nothing is closed, moved or decided. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer shows the records it holds, as before; an empty one next to another computer is named as unread.
- **External surfaces.** The Work page and the same read in the apps carry the purpose in a field they already know. Only the owner gets it; a team member gets an empty list, as before.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the read that builds the Work page, the page that shows a goal, and every reader of the loose cards.
- **Found:** the page already shows a goal in the opened row, and the read sent it empty for projects without a done list. Closed projects are left out of the rows, but their cards were not thought of.
- **Changed:** those two places in the same read. No second way to a purpose was built.

## Constitution check

One completed run, three possible points, answered here; the code stays.

- **An agent serves a team:** right that a team member gets an empty list. That is older than this change and is not touched by it. This change adds no reader and takes none away; which projects a member may see is a decision about access and belongs in a change of its own.
- **A multi-machine entity:** each computer reads the project records it holds, as before this change. An empty record next to another computer is named on the page as unread, so no computer passes off a part as the whole. With several active records in one topic the name comes from the first and the purpose from the last, so they can stem from two records; both belong to that conversation, and the cure is one purpose for all of them in the records.
- **Proof in the live channel:** right as a limit of this record. The tests prove what the running server hands to the page, and the page already shows that field when a row is opened. Whether an owner sees it that way is looked at on the running page at phone width after the installation, and it is not claimed here. That look is written down as owed in the working notes of the session that made this change.

## Framework generality

A read that leaves something out must also say where its parts went. What is finished goes with its project; what is open stays in sight.
