# A clear request to stop is acted on at once instead of being left to a backup: side effects

**Change class:** correction — corrects: observed: measured on 26 December 2026, clear requests to stop mostly stayed below the 0.9 that the first model needed to act, and the backup model answered once in 52 requests since 13 December. — surface: the first model now acts from 0.4 on.

Tier 1. Runtime file: src/core/emergencyStopJudge.ts. Test file: tests/unit/emergency-stop-judge-routing.test.ts.

- **Harm removed.** When the owner writes to an agent to stop at once, a small model judges the message. It acted alone only from 0.9 on. Measured on 26 December 2026: of 30 invented requests to stop almost all stayed below that and went to a backup model, which had answered once in 52 requests since 13 December. A stop that nobody judges arrives as an ordinary message and can wait behind work.
- **Smallest change.** One number: the first model acts from 0.4 on instead of 0.9.
- **Left out on purpose.** At 0.25 and below it is no stop, as before. Between 0.25 and 0.4 the backup model is asked, as before. The exact stop words, the check who wrote the message, its age and the receipt are not touched. What happens when neither model answers is a change of its own.
- **Over-block and under-block.** A message that only sounds like an order to stop can end the work in a conversation. In the measurements this did not happen. A request to pause the work here now counts as a stop; one that names another project can end the conversation it is written in, and that is repaired by the next change.
- **Failure.** As before: if no model answers, the message is delivered normally.
- **Does the server wait?** No. Fewer messages wait for the second model.
- **Layer and authority.** Messages judged between 0.4 and 0.9 are now a stop by the first model alone. Who may give a stop and which session it reaches is not changed. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer judges the messages that arrive at it. Nothing is sent to another computer.
- **External surfaces.** No page and no text changes. The existing answer after a stop appears in cases in which the message was only delivered before.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the record of the change that brought the judge, its two later repairs and the measurements of 17 and 26 December.
- **Found:** the repairs made the backup able to run and gave it more time. The number itself had never been changed.
- **Changed:** only the number. It was first proposed as 0.5; two clear requests lay just below that, so it became 0.4.

## Constitution check

One completed run, 113 standards, four possible points, answered here; the code stays.

- **Judgment within floors:** the model gives the judgment, and the two numbers only say when its answer is clear enough to act on. They come from a measurement, not from a proof: invented orders to stop lay at 0.44 and more, sentences that only sound like one at 0.29 and less. A real stop at 0.24 would still be missed, as before this change. Every stop that the first model decides alone is read for one week after the installation.
- **Intelligence infers, keywords only guard:** no word list is added. It is right that a request that names another project can stop the conversation it is written in. Before this change such a request went to the backup model, which could give the same answer. The wrong stop costs a restart; the missed stop lets an agent go on doing harm. That is why this change does not wait.
- **No deferrals:** both repairs that are named here have a number, a builder and a written order and are being built now: S1352 delivers a message that nobody could judge at once, S1353 carries out a pause or stop for the project it names.
- **Testing integrity:** the run named in this record holds the existing cases that start with a message and end with the session stopped, on both ways a message can arrive, and one of them runs from end to end. They are unchanged. The new cases are about the number, because only the number changed. After the installation the live question is asked again with real sentences, in private.

## Framework generality

Two mistakes are possible. A missed stop lets an agent go on doing harm. A wrong stop ends a session that can be started again. The number now follows that difference.
