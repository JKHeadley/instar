# Side-Effects Review — Group: an honest question and fewer writes

**Version / slug:** `group-an-honest-question-and-fewer-writes`

**Change class:** correction — corrects: observed: on 24 December 2026 five cards in the list of an owner said "looks done and needs your OK" while an item was still open for the owner to judge; and in the outage of 21 November 2026 the new lead froze while it wrote the file of waiting document rows once per row at every sync (20 waiting rows cost 41 writes on the code before this change) — surface: the project cards of the Chief of Staff on the work board and in Needs you, its daily note, and the synchronisation of documents between machines

1. **Harm, one per member:** (1) On 24 December 2026 five project cards said "looks done and needs your OK" while an item was still open for the owner to judge. (2) In the outage of 21 November 2026 the machine that took over froze while it wrote one file again and again. It was not seen in the last 7 days, because no row is waiting; a test shows it on the code before this change: 20 waiting rows, one check and one resend make 41 writes.
2. **Smallest change:** while an item is open for the owner to judge, the card and the daily note use the wording that already exists, "needs your decision", and ask that item; and a document row that goes on waiting stays in its place, so its file is written only when its content changes.
3. **Left out:** which cards are shown, and an answer "Not yet", which follows as its own change; the first arrival of many waiting rows, which still writes once per row so that each is safe on disk before the sender gets its answer. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The card no longer says that a project looks done while something is open | group-an-honest-question-and-fewer-writes.md | upgrades/side-effects/an-honest-question-and-fewer-writes.eli16.md |
| A look that finds nothing new writes nothing | group-an-honest-question-and-fewer-writes.md | upgrades/side-effects/an-honest-question-and-fewer-writes.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both are small, both leave every decision of the program as it is, and one test run serves them. Each can be undone alone.
- **What was run:** the members' test lists and the tests that read whole source folders, on this head joined with the main branch.
- **Interactions between the members:** none. The words of a card and the file of waiting document rows are separate paths.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** none. No card is hidden, and which document rows are accepted, refused or kept waiting is unchanged.
2. **Under-block:** a done list that no longer says what is missing still leads to a question; the question now shows the old item, so the owner sees what to correct. A write that fails is repeated at the next check.
3. **Level of abstraction:** the words change where the card and the note are written; the writing changes in the store that owns the file.
4. **Signal vs authority:** no new authority. No project is closed, hidden or started, and the checks of a row are called as before. See docs/signal-vs-authority.md.
5. **Interactions:** the kind of the card stays the same, so its readers work as before. The same row with another signature replaces the waiting one, in memory and on disk.
6. **External surfaces:** open cards change their title once, at the first check after the update; that sends no message.
7. **Multi-machine posture:** the machine that runs the Chief of Staff writes the card, and its record is copied to the others. Each machine keeps its own file of waiting rows; what machines send each other does not change.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored in a new form.

## Framework generality

Neither has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added. The check of waiting rows every minute exists already; it writes less.

## Tests

- Project cards: on the code before, exactly the 8 cases that ask for the new words fail; with the change 804 unit, 35 integration and 31 e2e cases pass. 6 cases of momentum-replay.test.ts are skipped, because they need a script that is not part of this repository.
- Waiting rows: on the code before, exactly the one new case of 11 fails, with 41 writes where 0 are expected; with the change 154 unit, 59 integration and 26 e2e cases pass, none skipped.

## 6b. Operator-surface quality

The title of a project card and the headline of the daily note say "needs your decision" while an item is open for the owner to judge, and the card asks that item. It no longer names a button that is not there. What a tap does is unchanged.

## 6c. Delight the user

The owner reads the question itself instead of a claim that is not true.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the wording for projects whose items agents measure, now used for the others too; and the report of the outage, which names the repeated writing and says that no change had repaired it.
- **Differs:** the wording applied only when an agent had taken over an item; for the writing there was nothing to reuse.

## Constitution check

Checked once for each change on 24 December 2026, both runs completed. Project cards: two possible findings, the reason for one card on all machines, now written in the record, and the fixed limits on the length of a card, which are older than this change. Waiting rows: one point, and it was right: an equal number of rows did not prove that the file was current when a write had failed; repaired by one line, with a test that is red without it.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Project cards ask the open point

### Three questions

1. **Harm removed, and how often:** on 24 December 2026 five project cards in the owner's list said `looks done and needs your OK` while an item was still open for the owner to judge. The owner had objected to one of them on 26 November. The words rested only on the merged pull requests that the project's done list names.
2. **Smallest change:** while an item is still open for the owner to judge, the card and the daily note use the wording that already exists for projects whose items agents measure: `needs your decision`, and the open item in its own words. Five lines in one file and one headline in another.
3. **Left out on purpose:** which cards are shown is unchanged on purpose, because some of the five are real questions. An answer `Not yet` follows as its own change. The two design documents of these cards still quote the old title.

### What is known and what is inferred

- Known: the title was chosen for projects whose whole done list can be checked by machine. Most projects have at least one item that only the owner can judge.
- Tried on the live data and dropped: hiding the card while the project has open promises. It would have hidden a real question and kept a false one.

### What changes

- `src/core/ChiefOfStaffWaitCards.ts`: a card whose automatic checks pass while a judged item is open is titled `needs your decision` and asks that item. It no longer names a button that is not on the card.
- `src/core/ChiefOfStaffLoop.ts`: the headline of the daily note says `need your decision` as soon as one listed project has an item to judge.
- Three test files: the old words are replaced and three cases are new.

### 1. Over-block

None. Nothing is refused or hidden.

### 2. Under-block

A done list that no longer says what is missing still leads to a question. The question now shows the old item, so the owner sees what to correct.

### 3. Level-of-abstraction fit

Where the text of the card and of the note is written. The rule that decides whether a card is shown is not touched.

### 4. Signal vs authority compliance

No authority. Only words change; no project is closed, hidden or started by this.

### 4b. Judgment-point check

No judgment by a model is added.

### 5. Interactions

The kind of the card stays `confirm`, so every reader of that kind works as before.

### 6. External surfaces

Cards that are open already change their title once, at the first check after the update. An edit of a card sends no message to the owner; only the row changes.

### 6b. Operator-surface quality

The owner sees other words: the card title and the headline of the daily note read "needs your decision", the card asks the item that is still open, and it no longer names a button that is not there. Which cards appear and what a tap does is unchanged.

### 6c. Delight the user

The owner reads the question itself instead of a claim that is not true.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: the claim is no longer made while something is open.

### 7. Multi-machine posture
machine-local BY DESIGN: One card for all machines: the machine that runs the Chief of Staff writes it, and the card record is copied to every other machine, so all of them show the same text.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** open and landed changes on the cards of the Chief of Staff, and the lists of three neighbouring projects
- **Found:** the wording for projects whose items agents measure
- **Differs:** it applied only when an agent had taken over an item.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: the code passes; the package is asked for.

## Member: Waiting document rows are written once

### Three questions

1. **Harm removed, and how often:** in the outage of 21 November 2026 the machine that took over froze while it wrote one file again and again. The report of that outage names this loop. It was not seen in the last 7 days, because no row is waiting. The basis for this change is the test that fails on today's code: 20 waiting rows, one check and one resend by a peer make 41 writes of the whole file.
2. **Smallest change:** a row that goes on waiting stays in its place and is not written again. The file is written when its content changes, and once at the end of a check. One file.
3. **Left out on purpose:** the first arrival of many waiting rows still writes the file once per row. That happens once for each row, and every row is safe on disk before the sender gets its answer.

### What is known and what is inferred

- Known: rows wait when the key of the machine that signed them is not known yet, for example after a machine was replaced.
- Known: a check runs every minute and after each page from a peer. A peer sends waiting rows again with each sync.

### What changes

- `src/documents/store.ts`: a check leaves a row that still waits where it is, and the file of waiting rows is written only when its content differs from what is on disk.
- `tests/unit/documents-store.test.ts`: one new case counts the writes over checks, resends, a changed signature, a failed write, a restart and the moment when the rows can be applied.

### 1. Over-block

None. Which rows are accepted, refused or kept waiting is unchanged.

### 2. Under-block

A file left behind with rows that were applied in the meantime is cleaned at the first check after a start, as before. A write that fails is repeated at the next check.

### 3. Level-of-abstraction fit

In the store that owns the file.

### 4. Signal vs authority compliance

No new authority. The checks of a row are called as before, with the same answers.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The same row with another signature replaces the waiting one, in memory and on disk, so a false copy cannot keep the right one out.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

A machine that takes over goes on answering while it waits for a missing key.

### Self-action
the check every minute exists already; it writes less.

### Simplest robust route
simplestRobustRoute: this is it: the repeated writing is gone.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine keeps its own file of waiting rows. What the machines send each other does not change.

### Team posture
Who sees which document is not touched.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of the store, its tests, and the report of the outage
- **Found:** the report names this loop and says that no change had repaired it
- **Differs:** nothing to reuse; the repair is in the loop itself.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: the code passes; the package is asked for.
