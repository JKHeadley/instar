# Side-Effects Review — Group: one list less, and the question in the history

**Version / slug:** `group-one-list-less-and-the-question-in-the-history`

**Change class:** correction — corrects: observed: on 24 December 2026 between 09:00 and 16:49 one agent's server stood still 15 times for 250 ms or longer (12.3 s in all) while it read the list of running programs directly; and between 16 and 24 December 2026 six messages with buttons that Telegram had accepted had no line in the history of their topic — surface: how often the server starts a blocking process listing, the history of a topic, and one text for agents about the checks of main

1. **Harm, one per member:** (1) On 24 December 2026, in eight hours, one server with about 25 sessions stood still 15 times for a quarter of a second or longer while it read the list of all running programs: 12.3 seconds in all, 4.3 seconds the longest. How large a part of this the change removes was not measured. (2) Between 16 and 24 December 2026 six messages with buttons were delivered but not written into the history of their topic, so a session did not see the question the owner answered in words. (3) A text for agents names two limits that the code raised some time ago.
2. **Smallest change:** the background read puts its list into the memory the direct read already has; after Telegram has accepted a message with buttons, the existing function that writes delivered messages into the history is called; and two numbers in one text are corrected.
3. **Left out:** a longer memory for the process list, the buttons themselves and old gaps in the history, and the design paper that describes the limits as they were decided at the time. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A list read less than two seconds ago is not read again | group-one-list-less-and-the-question-in-the-history.md | upgrades/side-effects/one-list-less-and-the-question-in-the-history.eli16.md |
| The text is written once Telegram has accepted the message | group-one-list-less-and-the-question-in-the-history.md | upgrades/side-effects/one-list-less-and-the-question-in-the-history.eli16.md |
| Two numbers follow the code | group-one-list-less-and-the-question-in-the-history.md | upgrades/side-effects/one-list-less-and-the-question-in-the-history.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all are small, none moves a decision of the program, and one test run serves them. Each can be undone alone.
- **What was run:** the lists each author ran, every unit test named after the session manager, and the tests that read whole source folders, on this head joined with the main branch.
- **Interactions between the members:** none. The list of programs, the history of a topic and a text for agents are separate paths.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** none. Nothing is blocked by any of them.
2. **Under-block:** a program that ends within the two seconds can still be seen, exactly as with the list the direct check keeps today. Old gaps in a history stay.
3. **Level of abstraction:** each change is made where the list is read, where the message is sent and where the text stands.
4. **Signal vs authority:** no new authority. The walk through the list and what counts as active are unchanged; the history line is marked as automatic and never as words of the owner. See docs/signal-vs-authority.md.
5. **Interactions:** a check that asks for a fresh list still reads one. The history refuses a second line for the same message.
6. **External surfaces:** nothing more is sent. The search over topics finds these questions too.
7. **Multi-machine posture:** each server looks at its own programs, and the history belongs to the machine that sent the message, as today.
8. **Rollback cost:** revert the commit, or one member's files. Lines already written do no harm.

## Framework generality

The process list serves sessions of every framework in the same way; no branch on claude-code, codex-cli or gemini-cli is touched.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added.

## Tests

- Process list: on the code before, exactly the one planned case of 24 fails; with the change 549 unit, 43 integration and 12 e2e cases pass, none skipped.
- History: on the code before, exactly the one planned case of 8 fails; with the change 208 unit, 44 integration and 27 e2e cases pass, none skipped. After that run a redundant topic number was taken out of one expected value; the case runs again in the joined run.
- Text: 425 unit and 3 integration cases pass, none skipped. Nothing behaves differently, so there is no failing run before it.

## 6b. Operator-surface quality

No screen, button or message changes.

## 6c. Delight the user

An owner may answer a question with buttons in their own words, and the agent knows what it had asked.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the two-second memory of the direct check, and the function that writes a delivered message into the history; both are used as they are.
- **Differs:** the background read did not fill that memory, and a question with buttons that goes out at the first try was not written.

## Constitution check

Checked once for each change on 24 December 2026, all three runs completed. Process list: one finding, why two seconds; it is the limit both ways already use. History: two findings; a history line that fails now leaves a trace in the server log, and the history keeps the same reach between machines as for every other message. Text: one finding, about other limits named in the same text, which belong to the code and are not touched.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The direct checks use the process list that was just read

Tier 1. Files: src/core/SessionManager.ts, tests/unit/session-manager-hotpath-helpers-async.test.ts, upgrades/next/direct-checks-use-the-shared-process-list.md (release note).

- **Harm removed.** A part of the waits above: those where the background way read the same list less than two seconds before. How large the part is was not measured.
- **Smallest change.** The background read puts its list into the memory the direct read already has. One line; the rest is the form around it.
- **Left out on purpose.** No longer memory, no setting, no change of a check to the background way, no change to what counts as active.

### Review

- **Over-block and under-block.** None. The walk through the list is the same function.
- **Age.** The list counts from the moment its read was STARTED, so it is never older than the two seconds the direct way accepts for its own list.
- **Fresh reads.** A check that asks for a fresh list still reads one itself, and it reads other columns.
- **Failure.** A failed background read leaves nothing behind; the direct way then reads for itself, as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Interactions.** A background list can replace a newer direct one. Both are under two seconds old by the same rule, and each keeps its own time.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each server looks at its own programs.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of both process lists in src/core/SessionManager.ts.
- **Found:** the direct way got its two-second memory for the reaper's rounds; on 24 December the idle check moved to the background way (#5109).
- **Differs:** neither of them let the direct way see the background list.

### Constitution check

Run once on the text before this section; 112 standards, one finding.

- **Judgment Within Floors** (why two seconds): not a new limit. It is the one both ways already use; this change only lets the direct way see a list inside it.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A question with buttons is kept in the history

Tier 1. Files: src/messaging/TelegramAdapter.ts, tests/unit/notification-owner-decision-category.test.ts, upgrades/next/offers-with-buttons-in-the-history.md (release note).

- **Harm removed.** A session reads the topic's history and does not see the question the owner answers in words.
- **Smallest change.** After Telegram has accepted the message, the existing function that writes a delivered message into the history is called. No new function.
- **Left out on purpose.** The buttons are not written, only the text. Messages with photos stay out of the history, as their own description says. Private messages to the owner are not touched.

### Review

- **Over-block and under-block.** Nothing is blocked.
- **Failure.** If the line cannot be written, the message still counts as delivered. Otherwise the caller would send the same question again. The server log says so.
- **Not delivered.** A message that was held or recorded quietly gets no line.
- **Twice.** The history refuses a second line for the same message number.
- **Layer and authority.** No decision changes. The line is marked as automatic and never as the owner's words. See docs/signal-vs-authority.md.
- **Interactions.** The search over topics and the short summaries get the line too, as for every message.
- **External surfaces.** None. Nothing more is sent.
- **Multi-machine posture.** The history belongs to the machine that sent the message, as for every message today.
- **Migration.** None. Old gaps are not filled.
- **Rollback.** Revert the commit. Lines already written do no harm.

### Seen before

- **Searched:** every place in src/messaging/TelegramAdapter.ts that sends and every place that writes the history.
- **Found:** messages delivered by a later try were missing in the same way; that was repaired on 23 December.
- **Differs:** that repair covers later tries, not a question with buttons that goes out at the first try.

### Constitution check

Run once on the text before this section; 112 standards, two findings.

- **Rule 2: Self-Hosting** (a failed history line was dropped without a trace): right, repaired. The server log names it now.
- **An Instar Agent Is Always a Multi-Machine Entity** (why does the history belong to one machine): no change here. The line goes through the same function as every other delivered message and gets exactly the same reach between machines; a different rule for this one kind of message would be the odd one.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The text about checks of main names the right hours

Tier 1. Files: src/data/awareness/local-verify-main-on-peers.md, upgrades/next/main-check-hours-in-the-agent-text.md (release note).

- **Harm removed.** An agent that is asked "why did main not get its own check yet?" reads two wrong limits: two and a half hours instead of four, three instead of six. Read today, 24 December 2026.
- **Smallest change.** Two numbers in one text.
- **Left out on purpose.** The design paper docs/specs/local-verify-peer-result-trust.md describes the limits as they were decided then and stays as it is. No test pins a number in a text.

### Review

- **Over-block, under-block, layer, authority, interactions.** Nothing runs differently. See docs/signal-vs-authority.md.
- **External surfaces.** The text agents read on every machine.
- **Multi-machine posture.** The same text everywhere, with each machine's own update.
- **Migration.** None of its own: texts in this folder reach existing agents by the update.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the history of both limits and the text.
- **Found:** the limits were raised in the code, the text was left behind.
- **Differs:** nothing else.

### Constitution check

Run once on the text before this section; 112 standards, one finding.

- **Judgment Within Floors** (fixed limits named in the same text: three failures, 30, 60 and 150 minutes): these stand in the lines around the two numbers and belong to the code. This change moves no limit.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
