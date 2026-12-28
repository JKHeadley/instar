- **Harm:** an owner was asked for something he had settled days before, sometimes in the same conversation. The answer stood in the stored messages, but nothing looked there before the question was sent.
- **Smallest change:** when a live reply asks the owner something, the server looks for the closest earlier messages of the agent that he answered, by meaning, over the index the conversation search already keeps. One small judgement names the one that asked for the same thing. The message then comes back to the agent once, unsent, with his words, their day and number, and what seems different. The agent acts on them, or sends the question with one sentence about what is different now.
- **Left out on purpose:** the review of outgoing messages and its prompt, who may send, every approval, and questions between agents. A standing permission that answered no similar question can be missed. Approval cards follow with their own change.

# Side-Effects Review — Group: before asking the owner again, the agent sees what he answered before

**Version / slug:** `group-answered-before-hint`

**Change class:** capability — ladder: not applicable: it only shows the agent an earlier answer of its owner before a question goes out, blocks nothing for good, and every fault lets the message go out

## Summary of the change

A hint to the sending agent before a question goes to its owner. Tier 2: it reads stored messages and asks one small judgement, has no authority over the message, and is undone by a revert.

## Composition

The single member is upgrades/side-effects/answered-before-hint.md, with its plain record upgrades/side-effects/answered-before-hint.eli16.md and its release fragment upgrades/next/answered-before-hint.md.

## Decision-point inventory

Two. Did the owner settle the same request? A small judgement by meaning names the message and his exact words; the program checks that he really wrote them. Is it still valid? The agent decides that, not the program.

## 1. Over-block

A question that only looks like an earlier one costs the agent one more step.

## 2. Under-block

A general permission without a similar question before it can be missed. So can a request in unusual words. In a trial with real repeats it finds about half. Of those it can find, a single run misses about one in seven.

## 3. Level-of-abstraction fit

Simplest sound route: the route every live reply to the owner passes, so that every session and every framework has it.

## Framework generality

The look is in the server, before a message is sent, so it is the same for claude-code, codex-cli, gemini-cli and every other framework.

## 4. Signal and authority

No authority changes. The hint decides nothing: the agent reads the earlier answer and may still ask with one sentence about what is different. An earlier answer is shown, never carried out by this change. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

One model judgment is added: did the owner settle the same request before? It receives the message and at most thirteen earlier messages with his answers. It returns which one, his words, the kind and the difference. The program checks that the words are really his. The outcome is a hint, never a block; every hint and every answer to it is in the tone-gate log. It was tried on real messages by a non-author, and its misses are named in this record.

## 5. Interactions

The review of outgoing messages runs unchanged and comes first: what it hands back is not looked at here. A hint that was answered is not given again for an hour, so two hints cannot send a message back and forth.

## 6. External surfaces

No page and no setting. A new advisory for the sending agent under the rule name B28_ANSWERED_BEFORE, answered with metadata.toneAdvisoryAck and one sentence in metadata.toneAdvisoryAckReason.

Where the effect can be read: every hint is one [tone-gate] line in the server log with the rule B28_ANSWERED_BEFORE and pass false; every message sent all the same is one such line with advisoryOverridden true and its sentence in overrideReasonHead. A message that was rewritten because of the hint also carries advisoryOverridden, but with an empty sentence; who counts overrides counts only lines with a sentence. The questions sent stand in the message store; the asking words of the module count them.

## 7. Multi-machine posture

Each machine looks in the messages and the index it holds itself. A machine without that index sends as before. Nothing new is stored or passed to another machine.

## 8. Rollback cost

Revert the change. Nothing is stored in a new place.

## Conclusion

An answer the owner has given is put before the agent at the moment it would ask again. Tried on a copy of a real message store, on that machine only: the search takes about a tenth of a second, its longest single read three thousandths. A judgement takes two to four seconds in the middle and runs beside the review. About one sent message in ten is judged, and about one or two in a hundred of those come back. A non-author read forty real messages without knowing the results.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. A hint waits for the agent only; the message can always be sent.

## Evidence pointers

tests/unit/answered-before.test.ts, tests/integration/telegram-reply-answered-before.test.ts, tests/e2e/answered-before-alive.test.ts. Tried on a copy of a real message store, on that machine only: the search takes about a tenth of a second, its longest single read three thousandths. A judgement takes two to four seconds in the middle and runs beside the review. About one sent message in ten is judged, and about one or two in a hundred of those come back. A non-author read forty real messages without knowing the results.

## Seen before

- **Searched:** the check of outgoing messages, the message store, the search over conversations and its index, the binding of an owner to a conversation, and the hints that already come back to an agent.
- **Found:** the check knows many reasons to hand a message back; none of them looks at what the owner has answered.
- **Found beside it:** a search by words does not find real repeats, because the same request comes back in other words. The index of meanings is on the machine already and does.
- **Found beside it:** the look takes a few seconds, so it runs beside the review and not after it.
- **Reused:** the store, the index with its local model, the owner binding and the usual way a hint is answered.

## Constitution check

One completed run, 113 standards, eight possible points. One was a mistake in the record and is corrected (the judgment is now named in 4b); the others are answered here and the code stays.

- **Do fixed words decide what is a question?** They only decide whether it is worth looking. A message with a question mark, "confirm", "approve", "reply" and similar words is looked at; a mere report is not. Whether the owner settled the same thing is judged by meaning.
- **Why are spending, credentials, trust and pairing left out?** A renewed question about them is always allowed. In the trial those hints were the needless ones.
- **Why is a hint not given again for an hour?** Two different hints could otherwise send the same message back and forth. It covers only the same earlier answer in the same conversation.
- **Why five seconds?** A person may be waiting for the message. The look runs beside the review, so it usually has more time than that. A late verdict costs at most one repeated question.
- **Must it be exactly one sentence?** No. The sender explains what is different in its own words; only an empty explanation is refused. No reason is judged.
- **Is a path of steps missing for a new capability?** It is on at once because it has no authority: it blocks nothing for good and every fault lets the message go out. Its effect is counted from the first day.
- **What about a machine without the index?** It sends as before. The index is built on each machine by the conversation search; this change adds no second one.
- **Does the count miss what the search misses?** Yes, and the record says so: about half of the real repeats are found. The repeated questions themselves are counted separately, by a person's reading, not by this module.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 26 December 2026. Project Alignment, also a non-author, judged the search on real messages without knowing the results.

**Verdict:** PASS on the code

1. The look starts beside the review and can never throw. A message the review hands back does not wait for it; one the review lets through waits at most five seconds.
2. The reader found that two hints could have sent a message back and forth. A hint that was answered is now settled before the review runs, and stays settled for an hour. A case checks it.
3. Only conversations whose proven owner is the same person are read, and only words he typed himself. The hint goes to the sending agent, not into the conversation.
4. The log line keeps the rule, the number, the first 80 characters of the message and the scrubbed sentence of the agent. The earlier words of the owner are not in it.
5. Asked for by the reader and written here: a message rewritten because of a hint also counts as overridden in the log, but with an empty sentence; only lines with a sentence are real overrides.

**What the second reader found.** Forty real messages were read without the results. Of the first version's six hints, two were useful; the other four were about a code, a payment or a pairing, which may be asked every time. Those kinds now get no hint, and words that only report ("confirmed", "approved") no longer count as asking. Both changes only take hints away. In repeated trials afterwards none of the needless hints came back. The reader's word: it finds about half of the real repeats, and it may land like that. The repeated trials used the same forty messages, so they are no fresh proof; the count in real use from the first day is.
