# A short answer stands beside what it answers

**Change class:** correction — corrects: observed: on 26 December 2026 short answers of the operator that settle something lasting ("yes" to a standing permission) were marked as over and done, or stood in the text after a compaction without the question, so nobody could use them — surface: the text an agent gets after a long conversation is condensed

## Summary of the change

Tier 1. `standingPacket.ts`: `renderLastingPages` prints the stored referent note beside a message that stands there whole; the heading explains the brackets. `TopicIntentExtractor.ts`: one sentence of `LASTING_RULE` says when a yes or a no is lasting.

## Decision-point inventory

One existing model question is worded more precisely: is this message lasting? Its answer only orders and selects what a recovery text shows. No new question and no new call.

## 1. Over-block

Nothing is blocked. More answers count as lasting, so the text holds a few more lines.

## 1b. Simplest robust route

Printing the agent's message in front of each yes would need no note, but it is long, and the message directly before is not always the one he answered. The stored note exists for this and is checked when it is written.

## 2. Under-block

- Answers from before this change mostly have no note. They stand alone, as before.
- A lasting yes that is marked as finished is still not shown. In a trial the new wording missed fewer than the old one, not none.
- The note is written by a model. It can be imprecise; that is why the heading says whose words it is, and why the message number stands beside it.

## 3. Level-of-abstraction fit

The note is read through the one function that checks whether it still belongs to his message. The wording has one source for every place that asks.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: a note is a derived hint. It gives no permission by itself and opens no gate.

## 4b. Judgment-point check

No fixed rule replaces a judgment. The model still decides, with a clearer question.

## 5. Interactions

- Stands on the change that gives the text more pages; a line with a note is longer and counts toward its page.
- `stubFor` returns nothing for a withdrawn note, for a message that is not the operator's, and for a message changed since.
- Marks already stored are not touched.

## 6. External surfaces

None. The staged files hold the operator's own words and the agent's note, on his own machine, as before.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

He does not have to explain again what he had said yes to.

## 7. Multi-machine posture

Machine-local by design: the text is built where the conversation runs.

## 8. Rollback cost

Revert the commit. Nothing stored has to be repaired.

## Self-action

None is added.

## Seen before

- **Searched:** the history of the lasting mark and of the referent note, on 2026-12-26
- **Found:** the note was already shown in the full recovery text, beside recent messages
- **Differs:** the text of lasting words, the one that always reaches the agent, did not use it

## Evidence pointers

- Three wordings were tried blind, by separate readers, on the same real short answers (private). The wording here loses nothing the old one had marked, adds standing permissions, and leaves nearly all approvals of a single change out.
- On a copy of a real conversation the note stands beside the short answer.
- 52 test files that name the changed modules, with the files every source change needs, passed on a second machine, joined with main: 570 unit, 50 integration and 46 end-to-end cases, none skipped. One file passed only after its last check was moved before the step that changes the order; it was run again alone, and no source file changed in between.
The old program with the new case fails exactly that one case, by the name written down before the run.
The type-check is green on the same source joined with main; since then only two lines of a test moved.
- Not proven yet: the new wording in the call the live server makes, and a short answer after a real compaction.

## Constitutional review

Checked once; two points.

- "The unit test sets the mark and the note itself, so it does not show that the new wording marks better, nor that a real compaction brings the answer back." Right. The unit case proves only the display. The wording was tried apart from it: separate readers marked the same real short answers blind, with the old wording and the new one. That was not the call the live server makes, so both are named as not proven yet and are looked at after the installation.
- "The limit of three passages and 300 characters can exclude a wish with more conditions." This limit is older than this change and not touched by it. A wish that does not fit is not cut: it gets no short form, is counted, and the text says where to read it whole.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt, schedule or call is added.

## Second-pass review

**Reviewer:** Ladder Operations

Read by Ladder Operations, who did not write it: code pass. The note comes only through the function that checks whether it still belongs to the message, and only beside a message shown whole; a message shown by chosen words never gets one. The page length counts the longer line, so nothing is pushed out without being counted.
The same reader read the whole change again after two lines of a test were moved: the code pass holds.
