- **Harm:** a one-shot run works through one task and never reads what is typed into its window. The server typed messages from other sessions into it all the same and recorded them as delivered, typed a second copy after five minutes, and told the sender after ten that the message was not read. On 24 December 2026, within 24 hours, 19 messages to five such runs went that way.
- **Smallest change:** before typing, the server asks whether the receiver is a one-shot run. If so it types nothing and tells the sender at once. The message stays in the inbox, where such a run can fetch it.
- **Left out on purpose:** marking a fetched message as read, because the inbox does not know who asks; and messages from other agents, where a refusal starts a second run of the same conversation.

# Side-Effects Review — Group: a message to a one-shot run is refused at once

**Version / slug:** `group-no-typing-into-a-one-shot-run`

**Change class:** correction — corrects: observed: on 2026-12-24 within 24 hours 19 messages between sessions were recorded as delivered to five runs that never read their window, typed a second time and reported as unread ten minutes later — surface: the answer of POST /messages/send and the delivery record of a message

## Summary of the change

Messages between sessions are no longer typed into runs that never read their window. Tier 1, about 24 lines in four runtime files.

## Composition

The single member is upgrades/side-effects/no-typing-into-a-one-shot-run.md, with its plain record upgrades/side-effects/no-typing-into-a-one-shot-run.eli16.md and its release fragment upgrades/next/no-typing-into-a-one-shot-run.md.

## Decision-point inventory

One added: whether the receiver is a one-shot run. It is read from the record of the run, not guessed.

## 1. Over-block

A message to a one-shot run is refused that was typed before. Nobody read it there, and it stays in the inbox.

## 2. Under-block

A run whose record does not say how it was started is treated as an ordinary session, as before.

## 3. Level-of-abstraction fit

Simplest sound route: one question, asked where the address is already checked, answered with the refusal that already exists for a wrong address. Changing only the later check for unread messages would keep the wrong word "delivered".

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli runs: it asks how a run was started, not which program runs in it.

## 4. Signal and authority

It refuses only what cannot be read, and says so. The sender decides what to do. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The check whether a message was read never sees such a message, because it was never delivered. The routes for a person's messages already pass over one-shot runs and are unchanged.

## 6. External surfaces

POST /messages/send can answer with the new reason one-shot-run, with the status it already uses for a message that was not delivered.

## 7. Multi-machine posture

The machine that holds the receiving run decides, because only it knows how the run was started. A message from another machine passes the same check there, and the sender gets the refusal the way it gets a wrong address today.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The sender learns the truth at once, and nothing is typed where nobody reads. That it works on a running server is not claimed: it is looked at after the next installation. Counted on 24 December 2026 at 23:21 Pacific in the message store of one server: 15 messages to two project sessions that were started as one-shot runs, and 4 to three one-shot jobs. The transcripts of the two sessions show that no typed message entered either of them; they had fetched their messages from the inbox themselves.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; one resend and one late notice fall away.

## Evidence pointers

tests/unit/refused-before-typing-cmt2792.test.ts and tests/integration/messages-reach-renamed-sessions-routes.test.ts, and the count in the message store.

## Seen before

- **Searched:** the history of the delivery of messages between sessions, of the check whether a message was read, and open changes that touch them.
- **Found:** #4574 and #4695 of December taught the server to look in the receiver's transcript, to send once more and then to tell the sender. #3426 made messages reach sessions at all. None of them looks at how the receiver was started. The routes for a person's messages already pass over one-shot runs.
- **Differs:** this change uses the same mark of a run for messages between sessions.

## Constitution check

One run, completed, one possible finding.

- **Rule 26, verify the state and not its symbol.** Answered, no change of the code. The mark is not a guess about the run: the launcher writes it when it starts a run with a task and without a window that is read, and nothing changes it later. The second reader counted on the live server: 25 running sessions, 2 with the mark, and these are the two that did not read. The screen of a window cannot answer the question better. A run without the mark gets its message typed as before, because to refuse a session that does read would lose a message that arrives today.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 24 December 2026, by reading. It ran no tests.

1. The refusal comes before typing. The state becomes failed and never delivered, so neither the retry nor the second copy after five minutes sees the message.
2. Messages from other agents are left as they are. Two runs of one conversation would be worse than a lost line.
3. The answer 502 with the notice is the same as for a wrong address today.
4. No order is recorded, because an order that nobody can see must not become overdue.
5. The check cannot hit a session that reads its window: the mark is set only at the start of a one-shot run and never changed. On the live server 2 of 25 running sessions had it, the two that were hit.
