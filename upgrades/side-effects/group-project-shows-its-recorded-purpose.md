- **Harm:** On the Work page a project without a done list shows its name and no purpose, although the purpose is written in its record. So nobody can read there what such a project is for or what its target is. And when an owner closes a project, its finished cards move to Cards in no project, as if they belonged nowhere. Both seen on 26 December 2026; two cards stood there from the hour of the closing.
- **Smallest change:** The purpose already stands in the project records that are read for the row. It is handed on in the field that was sent empty. A card that is done and belongs to a project that is not listed is not put among the loose ones.
- **Left out on purpose:** No new field, route, setting or page file. A project with a done list keeps the goal of that list. An open card of a project that is not listed stays visible.

# Side-Effects Review — Group: a project without progress checks shows its recorded purpose, and finished cards of closed projects leave the loose ones

**Version / slug:** `group-project-shows-its-recorded-purpose`

**Change class:** correction — corrects: observed: on 26 December 2026 opened projects without a done list showed no purpose on the Work page, and two finished cards of projects their owner had closed stood under Cards in no project. — surface: an opened project shows the purpose its record holds, and a finished card of a project that is no longer listed is left to the board.

## Summary of the change

readRegistryTopics takes the description of the last active record of a topic that has one, and composeProjects puts it into the goal of the row. composeProjects drops a card in the lane done from the loose ones when it names a project that is not listed, unless the tracked projects could not be read.

## Composition

The single member is upgrades/side-effects/project-shows-its-recorded-purpose.md, with its plain record upgrades/side-effects/project-shows-its-recorded-purpose.eli16.md and its release fragment upgrades/next/project-shows-its-recorded-purpose.md.

## Decision-point inventory

The card is left out by its lane and not by asking whether the project was closed, because a paused or finished project has the same effect and an open card must never disappear for any reason.

## 1. Over-block

While the tracked projects cannot be read, nothing is left out. When the project records cannot be read, a finished card of a project without a done list can be missing here; the page then says that it is incomplete, and the card stands on the board under Done. With several active records in one topic, the last one's purpose is shown.

## 2. Under-block

A purpose is shown as it is written. A poorly written one is a matter for the record, not for this read.

## 3. Level-of-abstraction fit

Simplest sound route: Both corrections stand in the one read that builds the page.

## Framework generality

A read that leaves something out must also say where its parts went. What is finished goes with its project; what is open stays in sight.

## 4. Signal and authority

Only what is shown changes. Nothing is closed, moved or decided. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment and no model call.

## 5. Interactions

The conversation tree uses the same records and keeps their names only. Counting and closing cards are not touched.

## 6. External surfaces

The Work page and the same read in the apps carry the purpose in a field they already know. Only the owner gets it; a team member gets an empty list, as before.

## 7. Multi-machine posture

Each computer shows the records it holds, as before; an empty one next to another computer is named as unread.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

An opened project says what it is for, and closing one leaves nothing finished behind. How it reads on the running page is looked at after the installation. Tests with invented projects: a recorded purpose with a target on a second line is shown as written; a paused record or a blank text adds none; a record without a purpose stays empty. A finished card of a project that is not listed is left out, an open one and a loose finished one stay, and nothing is left out while the tracked projects cannot be read. Through the running server a topic with two records shows its purpose once.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

## Evidence pointers

tests/unit/work-projects-read.test.ts, tests/e2e/project-roster-inventory-alive.test.ts. Tests with invented projects: a recorded purpose with a target on a second line is shown as written; a paused record or a blank text adds none; a record without a purpose stays empty. A finished card of a project that is not listed is left out, an open one and a loose finished one stay, and nothing is left out while the tracked projects cannot be read. Through the running server a topic with two records shows its purpose once.

## Seen before

- **Searched:** the read that builds the Work page, the page that shows a goal, and every reader of the loose cards.
- **Found:** the page already shows a goal in the opened row, and the read sent it empty for projects without a done list. Closed projects are left out of the rows, but their cards were not thought of.
- **Changed:** those two places in the same read. No second way to a purpose was built.

## Constitution check

One completed run, three possible points, answered here; the code stays.

- **An agent serves a team:** right that a team member gets an empty list. That is older than this change and is not touched by it. This change adds no reader and takes none away; which projects a member may see is a decision about access and belongs in a change of its own.
- **A multi-machine entity:** each computer reads the project records it holds, as before this change. An empty record next to another computer is named on the page as unread, so no computer passes off a part as the whole. With several active records in one topic the name comes from the first and the purpose from the last, so they can stem from two records; both belong to that conversation, and the cure is one purpose for all of them in the records.
- **Proof in the live channel:** right as a limit of this record. The tests prove what the running server hands to the page, and the page already shows that field when a row is opened. Whether an owner sees it that way is looked at on the running page at phone width after the installation, and it is not claimed here. That look is written down as owed in the working notes of the session that made this change.

## Second-pass review

**Reviewer:** No Security Stalls, a separate session that did not write the code.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The purpose comes only from records that are active and not closed. A blank text or a paused record adds nothing.
2. A project with a done list keeps its own goal. A team member still gets an empty answer.
3. A loose finished card without a project stays. An open card never disappears.
4. Limits: when the project records cannot be read, a finished card of a project without a done list can be missing here; the page then says that it is incomplete. With several active records in one topic, the last one's purpose is shown.
