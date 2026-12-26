After a long conversation is condensed, an agent sees a short text at once and is told to open a longer one. It rarely opens it, and the short text held fewer than half of the operator's lasting decisions.
A second short text now follows: one line for each lasting decision, newest first, always in the operator's own words, at most 8,000 characters. The recorder chooses the words in the call it already makes.
Taken out in the same change: identity lines that stand in the project file, which every session loads anyway. Left out: a new model call, a new setting, a longer first text.

# After a compaction the agent sees each lasting wish at once

**Change class:** correction — corrects: observed: on 26 December 2026, in copies of three long conversations, the text an agent sees at once after a compaction held fewer than half of the operator's lasting decisions, and agents opened the longer text in about one of nine compactions — surface: the text an agent receives after a compaction

## Summary of the change

Tier 1. `TopicIntentExtractor.ts` asks, in the call that already marks a message as lasting, for one to three passages copied word for word that carry the wish alone, and then for what they leave out; if the model names something, they are not kept. `userCorpus.ts` keeps them as positions in the message, only if they stand in it and are at most 300 characters together. `standingPacket.ts` stages a second text with the short one: lasting messages the short text does not show, newest first, as those words or as the whole message when it is short; the rest is counted. `lasting-words.mjs` prints it after a compaction if the hash in the fresh pointer fits. The fitter leaves out identity lines that stand in CLAUDE.md.

## Decision-point inventory

One judgment, made by the model that already reads the message: which passages carry the wish alone. The program checks only that they are the operator's words and short enough.

## 1. Over-block

Nothing is blocked.

## 1b. Simplest robust route

Whole messages alone were measured first and showed clearly fewer decisions in the same room. A longer first text was not possible: Claude Code passes at most 10,000 characters of one hook. So the second text has its own hook. No new call, setting or store.

## 2. Under-block

- With very many lasting messages the oldest do not fit. The text says how many are missing and where to look.
- A long message recorded before this change has no chosen words and is only counted.
- The model can choose a passage that misses a condition. The instruction asks for every condition, and the model checks itself; in a trial this left out most of the wrong passages and also some right ones. The program cannot check it, and a few passages that remain are still wrong. The way out is the longer text, where the message stands whole or is named with its place. The whole message stays in the longer text or is named there.
- Seeing a wish does not mean following it.
- A wish whose words the model finds wanting is only counted, also when they would have been good enough.

## 3. Level-of-abstraction fit

Choosing words stands in the recorder, cutting and staging where the short text is built, printing in a hook beside the existing one.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: the mark and the words are signals. They give no message more authority than it had; the lines are quotes of messages already labelled as the operator's.

## 4b. Judgment-point check

The choice of words is a judgment and stays with the model. A fixed cut after a number of characters was left out, because it would cut off conditions.

## 5. Interactions

- The short text, its hash check and its size are unchanged. Both texts are staged together and removed together.
- A message shown in the short text is not repeated in the second.
- A message whose decision a newer word replaced or withdrew is left out, by the rule the short text already uses.
- With compaction recovery switched off the hook prints nothing.

## 6. External surfaces

One new entry in the agent's `.claude/settings.json` (SessionStart, compaction only), added on update when missing. No route and no message.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

A wish said once does not have to be said again after a long conversation.

## 7. Multi-machine posture

Machine-local by design: each machine marks and stages from the records it holds, as for the short text.

## 8. Rollback cost

Revert the commit. The hook then finds no text and prints nothing; the stored positions are ignored.

## Self-action

None is added.

## Seen before

- **Searched:** the history of standingPacket.ts, userCorpus.ts and the recovery hooks, on 2026-12-26
- **Found:** S1311, S1341 and S1345, of 2026-12-25 and 2026-12-26
- **Differs:** those three put the operator's words first inside the two existing texts. The short one has too little room for them, and the longer one is rarely opened

## Evidence pointers

- Measured on copies of the real stores of three long conversations with the code of this change.
- Over three days agents opened the longer text within their first ten steps in about one of nine compactions.
- 145 test files that name the changed modules or the session-start entries passed on a second machine, joined with main: 1730 unit, 105 integration and 157 end-to-end cases. 9 more end-to-end cases of one file about the migrate command need a built command line and were skipped.
The old program with the new and changed cases fails exactly 11: nine new ones and two that count the new file and the new field.
The type-check is green on the same version joined with main.
- Not proven yet: a real compaction with this change.

## Constitutional review

Checked on the first draft; nine points. One was taken up as a repair, one example in a test was corrected.

- "Nothing that mattered is silently lost: when no missing message can be shown, its count disappears too." True, and repaired. The text now always names the number and the place.
- "Attributed Statements Trace to Their Source: an excerpt in a test drops 'by hand'." True for the example, and corrected. The program can check only that the words are the operator's; that every condition is in stands in the instruction, and the model now also names what its words leave out; then they are not kept.
- "The bounds of 300 and 8,000 characters are not derived." True, and left. Measured on copies, more room than 8,000 characters added nothing; a message that needs more than 300 stays whole in the longer text and is counted.
- "Seven days and five minutes" are the bounds the short text already uses; both texts are staged together.
- "The agent still has to search for what is missing." True. It concerns the oldest wishes only, and the number is named.
- "Identity lines are left out because they stand in CLAUDE.md." Claude Code loads that file into every session of the project; the saved whole block still holds the lines.
- "Only Claude Code, only Telegram." True. The short text has the same reach today; widening both is a change of its own.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt, schedule or call is added.

## Second-pass review

**Reviewer:** Ladder Operations

Read as the one non-author, three versions. Result: PASS on the code of the third version. No test was run by the reviewer.

- First version: words the operator had only pasted could stand under "his own words"; a session in a worktree got no second text, and the switch in the agent home was not heard; a short message was shown without checking that it is still the marked one. All three repaired, each with a case.
- Second version: the difference was read and passed.
- Third version: the difference was read and passed. A gap the model names, or no answer, keeps nothing, and the message is still counted. Known limit: a few passages that remain are still wrong; the longer text holds the way to the whole message.
- Condition: not in one group with another change of the settings steps in PostUpdateMigrator.ts.
