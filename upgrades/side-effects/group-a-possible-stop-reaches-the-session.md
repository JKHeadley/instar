- **Harm:** When the owner writes a request to stop in their own words, a first model judges it and a second one is the backup. On 25 December 2026 such a request got no answer from either. It was delivered like any other message and lay behind the running work. The backup had answered once in 52 requests since 13 December.
- **Smallest change:** If the first model was asked and gave no answer, and the backup does not say stop, the message is delivered at once: a session that is working is interrupted once, and one line stands before the text.
- **Left out on purpose:** Messages from the app are not touched, only Telegram. No second question to the first model. An exact stop word and a yes from either model stop the work as before. If the check is switched off, has no key, finds the message too long or cannot open its store, the message is delivered as today.

# Side-Effects Review — Group: a message that may be a stop is not left waiting when nobody could judge it

**Version / slug:** `group-a-possible-stop-reaches-the-session`

**Change class:** correction — corrects: observed: on 25 December 2026 a request to stop got no answer from either model and was delivered like any other message behind the running work; the backup had answered once in 52 requests since 13 December. — surface: such a message now interrupts the running step and says that it may be a stop.

## Summary of the change

emergencyStopJudge returns not-attempted when nothing was asked and null when an answer was asked for and is missing. Both Telegram ways turn the second into maybe-stop, store it in the existing route-through record and mark the message object. wireTelegramRouting adds the line and sends one Escape if checkSessionWorkState says working.

## Composition

The single member is upgrades/side-effects/a-possible-stop-reaches-the-session.md, with its plain record upgrades/side-effects/a-possible-stop-reaches-the-session.eli16.md and its release fragment upgrades/next/a-possible-stop-reaches-the-session.md.

## Decision-point inventory

The mark lives on the message object in memory, never in its text, so nobody can trigger it by writing something. How often an ordinary message interrupts work is counted in the first week.

## 1. Over-block

An ordinary message may interrupt a step when no model answers.

## 2. Under-block

A session on another computer gets the line but no interruption. If the check itself is switched off, nothing changes. Messages written in the app get neither, because only the two Telegram ways ask the judge.

## 3. Level-of-abstraction fit

Simplest sound route: The decision stands where the missing answer is known. The key press uses the existing queue of key presses for a session.

## Framework generality

Nobody knows whether the message is a stop, so the program does not end anything by guess. It makes sure that the one who can read it reads it now.

## 4. Signal and authority

The server may now send one Escape to a working session for a message of the verified owner that no model could judge. Who counts as the owner and which session it reaches is not changed. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The record that prevents a second delivery now also remembers that the message may be a stop, so a repeated delivery does not interrupt again. Exact stop words and a yes are handled before this.

## 6. External surfaces

No page changes. The agent sees one line before the message; the message itself stays as it was written in the history.

## 7. Multi-machine posture

Each computer judges the messages that arrive at it. If the session runs on another computer, the message goes there as today, with the line before the text and without the interruption.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A message nobody could judge interrupts the running step and is delivered with a line that says so. That sessions then read it at once is checked in real use in the first week. The end-to-end test sends the same message over both ways: in ten situations each it compares what reached the session, in which order, and how often each model was asked.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop, no retry and no further question to a model.

## Evidence pointers

tests/e2e/telegram-maybe-stop.test.ts, tests/integration/telegram-forward-sentinel-intercept.test.ts, tests/integration/operator-channel-sacred-wiring.test.ts, tests/unit/emergency-stop-judge-routing.test.ts, tests/unit/emergency-stop-user-message.test.ts. The end-to-end test sends the same message over both ways: in ten situations each it compares what reached the session, in which order, and how often each model was asked.

## Seen before

- **Searched:** both ways a Telegram message takes into the server, the judge and its backup, the record that prevents a second delivery, and how a key press reaches a session.
- **Found:** a missing answer was treated like a no on both ways.
- **Changed:** the missing answer now has a name of its own. A check that was never asked is told apart from one that did not answer.

## Constitution check

One completed run, 113 standards, four possible points, answered here; the code stays, the conclusion is worded more carefully.

- **Signal and authority:** a missing answer ends nothing. It interrupts one step so that the agent itself reads the message and decides, and the line tells it to go on if it is no stop. A no of the backup alone does not settle it, because the backup was built as a second voice and not as the judge. A stop read minutes too late costs more than one interrupted step.
- **Judgment within floors:** one key press is the limit on purpose. A second one could reach the moment in which the agent already reads the message and break that off. If the press fails, the message is still delivered with its line. How often that happens is seen in the first week.
- **Several computers:** right as a limit, and it is named. The message reaches the other computer with the line before it, as every message does today; the key press stays with the computer that runs the session. Reaching across is not part of this change, and it makes nothing worse there.
- **Verify the state:** right. The conclusion said that the message is read at once. The tests show what is sent to the session and in which order, not what an agent does with it. The conclusion now says that, and that it is looked at in real use.

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code; Codex Builder Two wrote it. Identity and Security Levels read the first version for who may trigger it, and Jev read the meaning of the final version. No Security Stalls read the code of the final version: PASS.

**Verdict:** PASS on the code, on 26 December 2026, by reading all six files, the end-to-end test and both ways a message takes. The proof is the run named in this record, not this reading.

1. Only a judge that was asked and gave no answer leads to the interruption. No key, a message that is too long, a check that is off and an unreadable store all lead to the ordinary delivery. The first version did not tell these apart; the second does.
2. A yes from the backup still stops the work. A no from the backup does not replace the missing answer of the first model.
3. The mark sits on the message object and not in its text, so no sender can produce it.
4. The Escape goes through the same queue as other keys, before the text, and only when the session is read as working. A failed look or key does not hold the message back.
5. The stored record keeps the mark, so a repeated delivery stays one interruption.
6. Limit: a session on another computer gets the line without the interruption.
