- **Harm:** on 27 December 2026 an answer that had been held up arrived in a conversation with the line "It answers an earlier message", although several messages had been written there since. The reader had to guess which one was meant, and an answer matched to the wrong question misleads.
- **Smallest change:** the line shows the first words of the message the answer was written after, read from the conversation log of the same machine at the moment the line is made. No new stored field, no question to another machine and no model.
- **Left out on purpose:** when an answer counts as late, how it is held, replaced and sent, the text of the answer itself, and the line of today wherever the message is not certain. What a machine that only passes an answer on writes into its own history is unchanged too.

# Side-Effects Review — Group: a late answer says which message it was written after

**Version / slug:** `group-a-late-answer-names-the-message-it-follows`

**Change class:** correction — corrects: observed: on 27 December 2026 an answer that arrived late said only that it answers an earlier message, so the reader could not tell which one — surface: the first line of a late answer in a conversation

## Summary of the change

followedMessage and followedWords in SessionDeliveryNotice.ts decide which message may be named and which words are shown. Both places that mark a late answer use them once. sentLateLine reads the line back from the sent text, so history and each later copy repeat it exactly.

## Composition

The single member is upgrades/side-effects/a-late-answer-names-the-message-it-follows.md, with its plain record upgrades/side-effects/a-late-answer-names-the-message-it-follows.eli16.md and its release fragment upgrades/next/a-late-answer-names-the-message-it-follows.md.

## Decision-point inventory

One, by fixed rules: is it certain which message of a person came last before the answer was written. No text is interpreted.

## 1. Over-block

Two messages in a row, a message the agent had not reacted to yet, a message in the same second as the answer, or a possible secret anywhere in the message lead to the line of today.

## 2. Under-block

A short acknowledgment counts as an answer. If both questions were confirmed that way, a late answer to the first stands behind the words of the second; the line says "follows", never "answers".

## 3. Level-of-abstraction fit

Simplest sound route: where the late line is already made. A record of the answered message from the session on would touch the queue, three kinds of replacement and other machines, and would still miss answers already waiting.

## Framework generality

The line is added by the server, after the session has written its answer. It is the same for sessions on claude-code, codex-cli, gemini-cli and any other framework.

## 4. Signal and authority

None is added. The line informs; it holds, ends and changes no delivery. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The check for repeated answers keeps comparing the text without the line. An answer that is marked already is never marked again, and its later copies carry the same line. The line for the session that wrote the answer is unchanged.

## 6. External surfaces

The first line of a late answer in the conversation and the same line in its history. No setting, route or page is new; the existing setting timezone decides about the clock time.

## 7. Multi-machine posture

The machine that marks the answer reads its own log of that conversation. A machine without that log writes the line of today and asks nobody.

## 8. Rollback cost

Revert the commit. Answers already marked keep their line; new ones get the line of today again.

## Conclusion

A late answer can be matched to its message without guessing, and where that is not certain it says no more than before. One look at up to 200 rows of one conversation, from the part of the log the server keeps in memory, and only when an answer is marked late. No model is asked and nothing goes to the network.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each late answer is marked at most once, with the longer line, the shorter one, or counted as unmarked as before.

## Evidence pointers

tests/unit/telegram-origin/session-delivery-notice.test.ts, tests/unit/telegram-origin/forwarded-delivery-history.test.ts, tests/unit/telegram-origin/held-reply-causal-retire.test.ts, tests/e2e/telegram-origin-causal-retire-alive.test.ts. One look at up to 200 rows of one conversation, from the part of the log the server keeps in memory, and only when an answer is marked late. No model is asked and nothing goes to the network.

## Seen before

- **Searched:** every caller of the line, every way a late answer is replaced, what history records, and what the log keeps of a message.
- **Found:** the line is made in two places, once per answer, and the time the answer was first written already travels through every replacement. No stored field says which message is answered, so the line says "follows" and not "answers".
- **Design text:** the plain page about conversations names the new line. The long technical page is unchanged; its short description of the old line stays true wherever the message is not certain.

## Constitution check

One completed run on 28 December 2026 at 00:57 Pacific, 113 standards, three possible points, all answered. No repair followed.

- **Does the line claim more than the server knows (Verify the State, Not Its Symbol)?** No. It says "follows" and never "answers", and that order in time is what the log proves. The line of before claimed more: "It answers an earlier message". The remaining case, a second question already confirmed with a short "got it", is named openly in the record: the line is true there and may still be misread.
- **Why at most 200 rows (Judgment Within Floors)?** The late answer is minutes or hours old, so its message stands near the end of the conversation. The number only bounds the look into memory. A message further back is not guessed: the line of before stays, and nothing is lost. A search through the whole log for a first line would cost more than the line is worth.
- **Do people see words they may not see (least revelation)?** The words are looked up by the chat and the conversation the answer itself goes to, and are written only there. Everybody who reads the answer reads the conversation in which the message stands. No other conversation, chat or machine is asked, forwarded text is never quoted, and one possible secret anywhere in the message keeps all of it out.

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, agreed the design and read the code in full on 28 December 2026.

**Verdict:** PASS on the code

1. The design was reviewed first. Its conditions: words only when it is certain which message came before, the line that was sent is kept for history and every later copy, and a clock time only with a known time zone.
2. The first reading found one case left: a second message that arrives while the answer is being written would have been named. The message is now named only when the agent wrote something after it, with a case of its own.
3. Checked and found good: secrets are looked for in the whole message, forwarded and agent-written rows are never named, and the short line follows when the long one does not fit.
4. The exact wording was agreed with the session that looks after texts for the owner, before the code was read.
