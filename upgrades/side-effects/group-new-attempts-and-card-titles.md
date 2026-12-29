# Side-Effects Review — Group: a project in a new attempt is not shown as stopped, and card titles start with the request

**Version / slug:** `group-new-attempts-and-card-titles`

**Change class:** correction — corrects: observed: a project that was already being tried again could briefly appear as stopped on the Needs you list when its progress record was incomplete; a long message reference could take up the beginning of a card title and hide the request itself — surface: the list Needs you and the titles of new cards on the Work Board

1. **Harm, one per member:** (1) A project that was already being tried again could briefly appear as stopped on the list Needs you, when its progress record was incomplete at that moment. (2) The title of a card could begin with a long message reference, so that the request itself was cut off and nobody could read from the list what the card is about.
2. **Smallest change:** (1) The reader of the dashboard keeps four progress fields of the last confirmed reading for at most ten minutes and uses them while a record is incomplete. LIVE: with the installation; no setting is needed. (2) New cards put the request first: known forms of message and request references are taken out of the title. LIVE: with the installation; no setting is needed.
3. **Left out:** (1) A stopped project outside progress tracking stays visible. No work is started and no saved decision changes. (2) The full request stays on the card exactly as it was written. Existing cards keep their titles.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A project being tried again stays off Needs you | group-new-attempts-and-card-titles.md | upgrades/side-effects/new-attempts-and-card-titles.eli16.md |
| Card titles start with the request | group-new-attempts-and-card-titles.md | upgrades/side-effects/new-attempts-and-card-titles.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** they are finished and touch no common file, so one run tests them together, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the short gap a revert does. For the card titles a revert does.

## Side-effects questions

1. **Over-block:** After ten minutes, a clock that ran back or a restart, the reader uses only the records it has. A title can lose a word that looks like a sender: "Answer 81400: say yes" becomes "say yes"; the card itself keeps the whole request.
2. **Under-block:** A project that stops anew can stay hidden from the list for at most ten minutes. A form of reference that is not known still stands in the title.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The change decides what a list shows for a moment; it starts and closes no work. The title is a label; the stored request goes on to decide the work. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. An incomplete read leaves the version empty, so the next request tries again; missing data never extends the ten minutes. The title is cleaned before the existing limit of its length applies.
6. **External surfaces:** The list Needs you, where a project in a new attempt no longer flashes up as stopped; The titles of new cards on the Work Board.
7. **Multi-machine posture:** The computer that serves the dashboard keeps the four fields in memory; nothing is sent to another one. The computer that writes the card prepares the title; the card and its number stay as they are.
8. **Rollback cost:** revert the commit, or one member's files. After a revert and a restart nothing of the reading is left. Titles that were saved stay as they are after a revert.

## Framework generality

The short gap is treated the same for every framework. The card titles are the same for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The short gap: without the repair but with the new test, joined with main, on the Mac mini on 29 December 2026: 6 of 7 cases of the test file pass and exactly one fails. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 16 cases of the 3 named files pass (9 unit, 0 integration, 7 end to end), none skipped.
- The card titles: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 41 of 51 cases of the test file pass and exactly ten fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 81 cases of the 4 named files pass (66 unit, 12 integration, 3 end to end), none skipped.

## 6b. Operator-surface quality

The list Needs you, with fewer false entries. The Work Board, with shorter titles on new cards.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The short gap adds no loop or timer. The card titles add no loop or timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The reader took each incomplete record as the truth; now it knows the last confirmed one. The title was the first piece of the message, reference included.

## Constitution check

Checked for each change by 29 December 2026 (one check for the short gap; one check for the card titles), every run completed; every point is answered in the member's record: One completed check for the short gap in the record against 113 standards with three points, all answered in its record, One completed check for the card titles against 113 standards with two points, both answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A project being tried again stays off Needs you

- **Harm:** A project already being tried again could briefly appear as stopped on the Needs you list when its progress record was incomplete.
- **Smallest change:** A project being tried again stays off Needs you during a brief gap in its progress record.
- **Left out on purpose:** A stopped project outside progress tracking stays visible. This change neither starts work nor changes a saved decision.

### Summary of the change

A project being tried again stays off Needs you during a brief gap in its progress record.

### Decision-point inventory

- A project being tried again stays off Needs you during a brief gap in its progress record.
- A stopped project outside progress tracking stays visible. This change neither starts work nor changes a saved decision.

### 1. Over-block

There is no saved reading on a cold start. After ten minutes, a clock reversal or a restart, the reader falls back to the available records. A recent reading can briefly conceal a newly stopped project.

### 2. Under-block

An incomplete read leaves the version empty, so the next request tries again. Missing data never extends the ten minutes.

### 3. Level-of-abstraction fit

Simplest sound route: The reader already knows which journal coverage is complete. Keeping four fields there avoids another disk read, a timer and a second source of project state.

### Framework generality

The dashboard reader keeps four progress fields in memory for at most ten minutes from the last confirmed reading. A verified unchanged version confirms that reading again.

### 4. Signal and authority

A stopped project outside progress tracking stays visible. This change neither starts work nor changes a saved decision. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An incomplete read leaves the version empty, so the next request tries again. Missing data never extends the ten minutes.

### 6. External surfaces

The existing Needs you list shows projects requiring attention. The changed reader returns the latest project records together with the last verified progress fields.

### 7. Multi-machine posture

The dashboard reader keeps four progress fields in memory for at most ten minutes from the last confirmed reading. A verified unchanged version confirms that reading again.

### 8. Rollback cost

Revert the change and restart the server to discard the in-memory reading.

### Conclusion

A stopped project outside progress tracking stays visible. This change neither starts work nor changes a saved decision. The reported timing fits a concurrent write, but the live incident was not reproduced. Count brief false stops for 24 hours after installation. The worker test checks both nine and eleven minutes.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A stopped project outside progress tracking stays visible. This change neither starts work nor changes a saved decision.

### Evidence pointers

tests/e2e/chief-of-staff-alive.test.ts. The reported timing fits a concurrent write, but the live incident was not reproduced. Count brief false stops for 24 hours after installation. The worker test checks both nine and eleven minutes.

### Seen before

A project already being tried again could briefly appear as stopped on the Needs you list when its progress record was incomplete.

### Constitution check

On 29 December 2026 at 13:22 Pacific, one completed review checked 113 standards and identified three points, each answered in the record.

Ten minutes is the maximum age chosen for this display, not a prediction of how long a retry takes. The worker test checks the list after nine minutes and after eleven minutes. A longer gap can show a project as stopped while it is still being retried.

The last good reading cannot establish what is happening now. A new stop may remain hidden until a complete read or the deadline. The reader leaves the version empty so the next request checks again. A failed read cannot renew the deadline. The list keeps a genuinely stopped project visible when progress tracking does not cover it.

The simplest robust route here is to keep just the four progress fields alongside the existing reader. The dashboard still receives new project records and the worker still reads on demand. A separate unknown state would require changing the list and its consumers. This bounded fallback changes only the display and makes no decision to resume or close work.

### Second-pass review

**Reviewer:** Claude Builder Four

**Verdict:** PASS on the code

The review covered the ten-minute limit, the incomplete version and the continued visibility of stopped projects outside progress tracking. The same lines were carried to the release base.

The edited test file passed all seven cases on GitHub Linux in hrow:parkedflash1LG (b279).

Tier 1. Runtime file: The dashboard reader retains the progress fields. The end-to-end test feeds an incomplete journal to the worker and checks both a tracked project and a genuinely stopped one.. Test file: tests/e2e/chief-of-staff-alive.test.ts.

- **Harm removed.** A project already being tried again could briefly appear as stopped on the Needs you list when its progress record was incomplete.
- **Smallest change.** A project being tried again stays off Needs you during a brief gap in its progress record.
- **Left out on purpose.** A stopped project outside progress tracking stays visible. This change neither starts work nor changes a saved decision.
- **Over-block and under-block.** There is no saved reading on a cold start. After ten minutes, a clock reversal or a restart, the reader falls back to the available records. A recent reading can briefly conceal a newly stopped project.
- **Failure.** An incomplete read leaves the version empty, so the next request tries again. Missing data never extends the ten minutes.
- **Does the server wait?** The change uses the existing journal read. The server waits for no additional work.
- **Layer and authority.** A stopped project outside progress tracking stays visible. This change neither starts work nor changes a saved decision. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The dashboard reader keeps four progress fields in memory for at most ten minutes from the last confirmed reading. A verified unchanged version confirms that reading again.
- **External surfaces.** The existing Needs you list shows projects requiring attention. The changed reader returns the latest project records together with the last verified progress fields.
- **Rollback.** Revert the change and restart the server to discard the in-memory reading.
- LIVE: available after installation

### Seen before

A project already being tried again could briefly appear as stopped on the Needs you list when its progress record was incomplete.

### Constitution check

On 29 December 2026 at 13:22 Pacific, one completed review checked 113 standards and identified three points, each answered in the record.

Ten minutes is the maximum age chosen for this display, not a prediction of how long a retry takes. The worker test checks the list after nine minutes and after eleven minutes. A longer gap can show a project as stopped while it is still being retried.

The last good reading cannot establish what is happening now. A new stop may remain hidden until a complete read or the deadline. The reader leaves the version empty so the next request checks again. A failed read cannot renew the deadline. The list keeps a genuinely stopped project visible when progress tracking does not cover it.

The simplest robust route here is to keep just the four progress fields alongside the existing reader. The dashboard still receives new project records and the worker still reads on demand. A separate unknown state would require changing the list and its consumers. This bounded fallback changes only the display and makes no decision to resume or close work.

### Framework generality

The dashboard reader keeps four progress fields in memory for at most ten minutes from the last confirmed reading. A verified unchanged version confirms that reading again.

## Member: Card titles start with the request

- **Harm:** A long message reference could take up the beginning of a card title and hide the request itself.
- **Smallest change:** New cards put the request first by removing familiar message and request references from the title.
- **Left out on purpose:** The full request stays on the card exactly as written. Existing cards keep their titles.

### Summary of the change

New cards put the request first by removing familiar message and request references from the title.

### Decision-point inventory

- New cards put the request first by removing familiar message and request references from the title.
- The full request stays on the card exactly as written. Existing cards keep their titles.

### 1. Over-block

The rule can mistake an instruction for a name. “Answer 81400: say yes” becomes “say yes” in the title. Check the full request for context.

### 2. Under-block

If no letters or numbers remain after cleanup, the original text supplies the title. Unrecognised formats can still show a reference.

### 3. Level-of-abstraction fit

Simplest sound route: Only the existing card writer creates this title. Changing that one display field avoids rewriting saved requests or editing old cards.

### Framework generality

The work board cleans the title before applying its existing length limit. The card still uses the same identity and conversation.

### 4. Signal and authority

The full request stays on the card exactly as written. Existing cards keep their titles. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

If no letters or numbers remain after cleanup, the original text supplies the title. Unrecognised formats can still show a reference.

### 6. External surfaces

The first contact is the card title. The card still carries the full request in its details.

### 7. Multi-machine posture

The work board cleans the title before applying its existing length limit. The card still uses the same identity and conversation.

### 8. Rollback cost

Revert the change to restore the previous rule for future cards. Titles already saved remain unchanged.

### Conclusion

The full request stays on the card exactly as written. Existing cards keep their titles. Compare titles and full requests on newly created cards. The tests include source references, target quantities, years, version numbers and brackets containing ordinary words.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The full request stays on the card exactly as written. Existing cards keep their titles.

### Evidence pointers

tests/unit/agent-work-cards-gate.test.ts. Compare titles and full requests on newly created cards. The tests include source references, target quantities, years, version numbers and brackets containing ordinary words.

### Seen before

A long message reference could take up the beginning of a card title and hide the request itself.

### Constitution check

On 29 December 2026 at 13:17 Pacific, one completed review checked 113 standards and identified two points, each answered in the record.

A title can lose an instruction when its opening looks like a sender and a message number. For example, “Answer 81400: say yes” appears as “say yes”. The rule formats a short label only. The card retains the original request, which continues to determine the work. The tests compare the shortened title with the complete request and cover numbers that belong to a request.

The card writer preserves the original wording automatically. Nobody has to reconstruct it, enter it again or correct a card to keep the instruction. Someone scanning titles alone may still miss that context. The full request is available on the card.

### Second-pass review

**Reviewer:** Jobs and Projects, with Increasing Throughput reviewing the title function

**Verdict:** PASS on the code

The review covered the shortened title and the full request kept on the card. Revision four carries the reviewed changes to the release base.

The edited test file passed all 51 cases on GitHub Linux in hrow:plaintitles4LG (b279).

Tier 1. Runtime file: The work board gate creates the title. Its unit test checks that the original request remains available beside the shorter title.. Test file: tests/unit/agent-work-cards-gate.test.ts.

- **Harm removed.** A long message reference could take up the beginning of a card title and hide the request itself.
- **Smallest change.** New cards put the request first by removing familiar message and request references from the title.
- **Left out on purpose.** The full request stays on the card exactly as written. Existing cards keep their titles.
- **Over-block and under-block.** The rule can mistake an instruction for a name. “Answer 81400: say yes” becomes “say yes” in the title. Check the full request for context.
- **Failure.** If no letters or numbers remain after cleanup, the original text supplies the title. Unrecognised formats can still show a reference.
- **Does the server wait?** The title is prepared locally. The server waits for no additional work.
- **Layer and authority.** The full request stays on the card exactly as written. Existing cards keep their titles. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The work board cleans the title before applying its existing length limit. The card still uses the same identity and conversation.
- **External surfaces.** The first contact is the card title. The card still carries the full request in its details.
- **Rollback.** Revert the change to restore the previous rule for future cards. Titles already saved remain unchanged.
- LIVE: available after installation

### Seen before

A long message reference could take up the beginning of a card title and hide the request itself.

### Constitution check

On 29 December 2026 at 13:17 Pacific, one completed review checked 113 standards and identified two points, each answered in the record.

A title can lose an instruction when its opening looks like a sender and a message number. For example, “Answer 81400: say yes” appears as “say yes”. The rule formats a short label only. The card retains the original request, which continues to determine the work. The tests compare the shortened title with the complete request and cover numbers that belong to a request.

The card writer preserves the original wording automatically. Nobody has to reconstruct it, enter it again or correct a card to keep the instruction. Someone scanning titles alone may still miss that context. The full request is available on the card.

### Framework generality

The work board cleans the title before applying its existing length limit. The card still uses the same identity and conversation.
