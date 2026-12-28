# A late answer says which message it was written after: side effects

**Change class:** correction — corrects: observed: on 27 December 2026 an answer that arrived late said only that it answers an earlier message, so the reader could not tell which one — surface: the first line of a late answer in a conversation

Tier 1. Runtime file: src/messaging/telegram-origin/SessionDeliveryNotice.ts, src/messaging/telegram-origin/ForwardedDeliveryHistory.ts, src/messaging/telegram-origin/TelegramOriginRuntime.ts, src/messaging/telegram-origin/OriginForwardToHolder.ts, src/commands/server.ts. Test file: tests/unit/telegram-origin/session-delivery-notice.test.ts, tests/unit/telegram-origin/forwarded-delivery-history.test.ts, tests/unit/telegram-origin/held-reply-causal-retire.test.ts, tests/e2e/telegram-origin-causal-retire-alive.test.ts.

- **Harm removed.** On 27 December 2026 an answer that had been held up arrived in a conversation with the line "It answers an earlier message", although several messages had been written there since. The reader had to guess which one was meant, and an answer matched to the wrong question misleads.
- **Smallest change.** The line shows the first words of the message the answer was written after, read from the conversation log of the same machine at the moment the line is made. No new stored field, no question to another machine and no model.
- **Left out on purpose.** When an answer counts as late, how it is held, replaced and sent, the text of the answer itself, and the line of today wherever the message is not certain. What a machine that only passes an answer on writes into its own history is unchanged too.
- **Over-block and under-block.** Over-block: some lines that could name a message do not, for example when two messages came shortly after each other. Under-block: when the agent has already confirmed a second question with a short "got it", a late answer to the first one names the second; that is true but may be misread.
- **Failure.** No log, an unreadable log, an unknown time zone or a missing field lead to the line of today. If the longer line would need a second message part, the shorter one is used, so an answer never loses its mark.
- **Does the server wait?** None. The log rows are read from memory while the line is made, and the sending goes on in the same step.
- **Layer and authority.** None is added. The line informs; it holds, ends and changes no delivery. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that marks the answer reads its own log of that conversation. A machine without that log writes the line of today and asks nobody.
- **External surfaces.** The first line of a late answer in the conversation and the same line in its history. No setting, route or page is new; the existing setting timezone decides about the clock time.
- **Rollback.** Revert the commit. Answers already marked keep their line; new ones get the line of today again.
- LIVE: on with the installation.

## Seen before

- **Searched:** every caller of the line, every way a late answer is replaced, what history records, and what the log keeps of a message.
- **Found:** the line is made in two places, once per answer, and the time the answer was first written already travels through every replacement. No stored field says which message is answered, so the line says "follows" and not "answers".
- **Design text:** the plain page about conversations names the new line. The long technical page is unchanged; its short description of the old line stays true wherever the message is not certain.

## Constitution check

One completed run on 28 December 2026 at 00:57 Pacific, 113 standards, three possible points, all answered. No repair followed.

- **Does the line claim more than the server knows (Verify the State, Not Its Symbol)?** No. It says "follows" and never "answers", and that order in time is what the log proves. The line of before claimed more: "It answers an earlier message". The remaining case, a second question already confirmed with a short "got it", is named openly in the record: the line is true there and may still be misread.
- **Why at most 200 rows (Judgment Within Floors)?** The late answer is minutes or hours old, so its message stands near the end of the conversation. The number only bounds the look into memory. A message further back is not guessed: the line of before stays, and nothing is lost. A search through the whole log for a first line would cost more than the line is worth.
- **Do people see words they may not see (least revelation)?** The words are looked up by the chat and the conversation the answer itself goes to, and are written only there. Everybody who reads the answer reads the conversation in which the message stands. No other conversation, chat or machine is asked, forwarded text is never quoted, and one possible secret anywhere in the message keeps all of it out.

## Framework generality

The line is added by the server, after the session has written its answer. It is the same for sessions on claude-code, codex-cli, gemini-cli and any other framework.
