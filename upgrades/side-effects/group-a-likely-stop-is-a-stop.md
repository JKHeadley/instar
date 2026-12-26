- **Harm:** When the owner writes to an agent to stop at once, a small model judges the message. It acted alone only from 0.9 on. Measured on 26 December 2026: of 30 invented requests to stop almost all stayed below that and went to a backup model, which had answered once in 52 requests since 13 December. A stop that nobody judges arrives as an ordinary message and can wait behind work.
- **Smallest change:** One number: the first model acts from 0.4 on instead of 0.9.
- **Left out on purpose:** At 0.25 and below it is no stop, as before. Between 0.25 and 0.4 the backup model is asked, as before. The exact stop words, the check who wrote the message, its age and the receipt are not touched. What happens when neither model answers is a change of its own.

# Side-Effects Review — Group: a clear request to stop is acted on at once instead of being left to a backup

**Version / slug:** `group-a-likely-stop-is-a-stop`

**Change class:** correction — corrects: observed: measured on 26 December 2026, clear requests to stop mostly stayed below the 0.9 that the first model needed to act, and the backup model answered once in 52 requests since 13 December. — surface: the first model now acts from 0.4 on.

## Summary of the change

The band of the judge changes from noMax 0.25, yesMin 0.9 to noMax 0.25, yesMin 0.4. settleJevProbability and the backup path are unchanged.

## Composition

The single member is upgrades/side-effects/a-likely-stop-is-a-stop.md, with its plain record upgrades/side-effects/a-likely-stop-is-a-stop.eli16.md and its release fragment upgrades/next/a-likely-stop-is-a-stop.md.

## Decision-point inventory

The number was chosen after looking at these sentences, so the week after the installation is its real test: every stop that the first model decides alone is read afterwards.

## 1. Over-block

A pause request that names another project can stop the conversation it stands in, until the change behind this one is there.

## 2. Under-block

A request to stop that the model puts below 0.4 still depends on the backup.

## 3. Level-of-abstraction fit

Simplest sound route: The number stands in the one definition of this question. Other questions to the same model keep their own numbers.

## Framework generality

Two mistakes are possible. A missed stop lets an agent go on doing harm. A wrong stop ends a session that can be started again. The number now follows that difference.

## 4. Signal and authority

Messages judged between 0.4 and 0.9 are now a stop by the first model alone. Who may give a stop and which session it reaches is not changed. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The check of the sender, the age of the message, the target session and the receipt come after the judgment and are unchanged. The record of each judgment now names the new limits.

## 6. External surfaces

No page and no text changes. The existing answer after a stop appears in cases in which the message was only delivered before.

## 7. Multi-machine posture

Each computer judges the messages that arrive at it. Nothing is sent to another computer.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A likely stop is treated as a stop. On 26 December 2026, live question, three times each: 30 invented requests to stop, lowest 0.44; 30 invented messages that only sound like one, highest 0.29; 85 ordinary messages of the week, highest 0.17.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop and no new question.

## Evidence pointers

tests/unit/emergency-stop-judge-routing.test.ts. On 26 December 2026, live question, three times each: 30 invented requests to stop, lowest 0.44; 30 invented messages that only sound like one, highest 0.29; 85 ordinary messages of the week, highest 0.17.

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

## Second-pass review

**Reviewer:** Identity and Security Levels, a separate session that did not write the change. The session that wrote it is Increasing Throughput.

**Verdict:** PASS on the code, on 26 December 2026, by reading both files and the function that turns the number into an answer. The proof is the run named in this record, not this reading.

1. At 0.4 and above the answer is yes, at 0.25 and below no, and strictly between the two the backup model is asked. Only the limit changes behaviour.
2. The cases cover a yes, a no and an unsure answer. The value 0.4 itself is confirmed by reading, not by a case of its own.
3. The older cases of an unsure answer moved from 0.5 to 0.3, because 0.5 is now a yes. None was dropped.
4. Limit: a message that names another project can stop the conversation it is written in. The change behind this one repairs that.
