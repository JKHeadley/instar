# Side-Effects Review — A project card asks a real question

**Version / slug:** `project-card-asks-question`

**Change class:** correction — corrects: observed: on 25 December 2026 five project rows in the Needs you list said "Decide:" followed by a statement, four of them about the owner in the third person, so none could be answered — surface: the project cards of the Chief of Staff on the work board and in Needs you

- Harm and count: the owner's list held five rows on 25 December 2026 at 03:28 Pacific, and all five read like "Decide: [the owner] finds the weekly report useful." That is no question, and four of the five speak to the owner about the owner. The Laptop did not answer that read, so its rows may be missing from the count.
- Smallest change: the card's own ask. An item written about the owner is asked of the owner ("Do you find the weekly report useful?"); every other item is quoted and asked as it stands ("Is this true? …").
- Left out: the daily Telegram note, on purpose. It counts by the exact text how often it asked, so new words there would ask the owner all over again. Also left out: the second link in the row, which the owner approved on 18 November 2026 (docs/specs/work-board-cards-appear.md §3, amendment of that day), and whether a row needs the owner at all, which is decided per project and not by this text.

## What this composition holds

| Part | What it does |
|---|---|
| src/core/ChiefOfStaffWaitCards.ts | writes the ask on the card |
| src/commands/server.ts | hands over the owner's name the server already knows |
| tests/unit/chief-of-staff-wait-cards.test.ts, tests/integration/cos-measured-restore.test.ts | the wording rule, and the real loop, board and list; the note keeps its words |

## Decision points
One: does the item start with the owner's name, or "the owner" or "the operator", followed by finds, likes, accepts, approves or wants? Then it becomes "Do you …?". After "confirms" only what is to be confirmed is asked: "Is this true? …". A statement about anyone else, or an unknown owner name, is quoted. Only the wording depends on it.

## Self-action
unbounded-self-action: none. An open card gets the new words once, at the next check of its project.

## Signal vs authority
No authority added (docs/signal-vs-authority.md). Who may answer, and what an answer does, is unchanged.

## Interactions
The open question on a card is replaced once by the same question in new words; an earlier "Not yet" still counts, because it is read by its time and not by its text. A question that a project's own session put on the card is never replaced, as before. No message is sent by the change.

## External surfaces
The same text in the list and on the card, on the dashboard and in the apps, because the server writes it. No route or stored field is new.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. The question comes first, then what "Not yet" does.
2. **Zero raw internals as primary content?** Yes.
3. **Destructive actions de-emphasized?** Not applicable: no action is added.
4. **Plain language and phone width?** Yes. At 390 pixels the rows wrap, are shorter than before, and nothing runs off the side.

## 6c. Delight the user (Delight the User standard)

The owner reads a question that can be answered. The pictures show the shipped page code at 390 by 844 in Chromium on 25 December 2026 with two made-up projects and a made-up owner named Ada. The texts were typed in as this server writes them; it is not a live dashboard or a physical phone.

- Before: upgrades/side-effects/shots/project-card-asks-question/before-390.png

- After: upgrades/side-effects/shots/project-card-asks-question/after-390.png

## Simplest robust route
simplestRobustRoute: this is it: one function writes the sentence from the item's own text and the owner's name. Asking a model for the wording, or rewriting the stored items of each project, would do more for the same sentence.

## Team posture
The card is addressed to the owner, as its title "needs your decision" already says, and only the owner's tap is accepted. That is unchanged.

## Multi-machine posture
The text is written by the machine that runs the Chief of Staff and copied with the card. While two machines run different versions the wording can change once at a hand-over; the question stays the same.

## Rollback cost
Revert the commit. The cards get their earlier words at the next check.

## Seen before

- **Searched:** the wording of project cards and of the daily note, the sign-off page of 29 November 2026 and open and landed changes on these cards
- **Found:** #5113 and #5114, which made the card ask about the open item and offer "Not yet"
- **Differs:** they chose what is asked and which answer is offered; the sentence itself stayed a statement.

## Constitution check

One completed run on 25 December 2026, 112 standards, five findings:

- The approval of the second link had no source: added in the first section.
- The field for the simplest route was missing: added.
- Who reads "Do you …?": answered under Team posture.
- The 14 days after "Not yet" have no measured basis: they came with #5114 and are not changed here.
- No proof on the live dashboard: possible only after the change is installed. Then the live list is read again. It has not been done yet.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), code pass on 25 December 2026.

**Pictures reviewed (Ladder Operations):** before-390.png: two rows, each "Decide:" and a statement. after-390.png: the same two rows as questions; nothing runs off the side. The reviewer asked for the narrower replacement of “they want”, which is made.
