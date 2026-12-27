- **Harm:** on 25 December 2026 at 14:13 a session left behind on one machine answered in a conversation that had already moved to another machine, so the person had two answers. The refusal for such a session depends on an entry that a periodic check writes later. Until then nothing holds its reply back.
- **Smallest change:** one question more in the reply route, asked only when no entry exists: is the sender a verified local session of a conversation that another machine owns, has the session there answered the last message, and has it received this text? Only three times yes holds the reply back.
- **Left out on purpose:** the switch and practice mode, the periodic check and its entries, the tool half, notices of the server, replies without a session credential and prepared sends. In practice mode nothing is read, handed over or refused.

# Side-Effects Review — Group: a session left behind by a move no longer gives a second answer

**Version / slug:** `group-left-behind-session-stops-answering-twice`

**Change class:** correction — corrects: observed: on 25 December 2026 at 14:13 a session left behind on one machine answered in a conversation that had already moved to another machine — surface: src/server/routes.ts, POST /telegram/reply

## Summary of the change

One question more in the reply route, only for a session left behind by a move, and one sentence more after a refused restart. No stored field, no setting. Undone by a revert, or by practice mode, which refuses nothing.

## Composition

The single member is upgrades/side-effects/left-behind-session-stops-answering-twice.md, with its plain record upgrades/side-effects/left-behind-session-stops-answering-twice.eli16.md and its release fragment upgrades/next/left-behind-session-stops-answering-twice.md.

## Decision-point inventory

Two. First: may this reply go out? It is held back only when ownership, the recorded author, the order of the messages and the arrival of the text are all known. Everything else goes out. Second: what may another of the own machines read of a message? Its delivery phase and whether it was typed in, for one exact id; the text stays refused.

## 1. Over-block

If the session on the new machine has sent only a receipt in unusual words, the reply here is held back. Its text was handed over before, so it is not lost.

## 2. Under-block

A second answer still goes out when the author of the first is not recorded, when a machine cannot be asked, when the text is only queued over there, or when all of it takes longer than 15 seconds. A relay without a session credential is never asked.

## 3. Level-of-abstraction fit

Simplest sound route: the reply route of the server, because every reply of a session passes it, and only there are the sender, the owner and the log known together.

## Framework generality

The question is asked in the server, in front of the send. It does not depend on claude-code, codex-cli, gemini-cli or another framework.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

An entry of the periodic check is asked first and decides as before. The relay from another machine carries no session credential, so the answer of the rightful session is never held back. A refusal is final for the reply script; it does not try again.

## 6. External surfaces

The person sees one answer instead of two. The left-behind session sees a refusal that says its text was handed over. A refused restart ends with what to do next.

## 7. Multi-machine posture

This is about several machines. The leading machine reads its own log and the recorded author; any other machine asks all of them, and one that does not answer lets the reply out. With one machine nothing is asked.

## 8. Rollback cost

Revert the change. Nothing is stored. At once and without a revert: practice mode of the existing stand-down switch, which refuses nothing.

## Conclusion

The second answer of a left-behind session is held back only when the first answer is there and the text is not lost. Every doubt lets it out. No measurement of speed was made. The question has one limit of 15 seconds in all, and it is asked only when ownership already points to another machine.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One loop is added: it asks twice a second whether the text has arrived, ends with arrival, with any other outcome or after 15 seconds, and runs once for one reply. No timer stays behind.

## Evidence pointers

tests/integration/standdown-leftover-reply.test.ts, tests/integration/session-refresh-dead-topic-route.test.ts, tests/unit/telegram-reply-bounded-outcome.test.ts, tests/unit/pool-route-get.test.ts, tests/e2e/standdown-lifecycle.test.ts. No measurement of speed was made. The question has one limit of 15 seconds in all, and it is asked only when ownership already points to another machine.

## Seen before

- **Searched:** the reply route, the relay between machines, the stand-down registry, the conversation log, the recorded origin of messages, the route between sessions, open pull requests and the earlier draft of this repair.
- **Found:** the earlier draft refused as soon as the session on the other machine was running. A running session that says nothing would then have left the person without any answer. The leading machine keeps passed-on answers as its own, so the author can only be read from the recorded origin.
- **Reused:** the ownership record, the live report of the other machine, the recorded origin, the check for a mere receipt, the existing way between sessions with its delivery record. No new store, field, word list or setting. One read is added to the list of signed reads between the own machines: how far a handed-over message came, without its text.
- **Honest limit:** a receipt in unusual words counts as an answer. The text is then not lost, because the other session has it.

## Constitution check

One completed run, 113 standards, five possible points, all answered. No point asked for a change of the code; the limits it names are in the paper.

- **May a session that is not the owner still send when something is not known?** Today it always may, and this change takes the certain cases away. The order that the standard protects is one voice. The harm it must not cause is no voice: on 4 December 2026 the session left behind was the only one that answered. So a doubt lets the reply out. The plan document chose this side before, for the time when two machines cannot reach each other.
- **Does a word list decide what is an answer?** The list exists and is used in one direction only: a text it knows as a receipt does not count, which lets more replies out. A receipt in unusual words can still count as an answer. Then the reply is held back only after its text has reached the other session, so nothing the person needs is lost.
- **Where do 15 seconds and two questions a second come from?** They are chosen, not measured, and the paper says so. The person waits for this reply, so the wait must end soon, and the script that sends replies waits longer than that. If the text arrives later, both sessions have it, and the handed-over message says that it may also have been sent.
- **Is the asking loop bounded?** Yes: one loop for one reply, at most 15 seconds and so about thirty small questions, no second run and no memory of a failure. It ends at the first answer that cannot become an arrival. A growing pause would only make the person wait longer within the same limit.
- **Who may read how far a message came?** Only another machine of the same agent, over the existing signed read, for one exact message id. It gets the phase and whether the text was typed in, never the text, the sender or the subject. People and their rights in a conversation are not touched: no person can call this read through it. Identity and Security Levels read this one read and agreed.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code and every case line by line on 26 December 2026. Identity and Security Levels read the one new signed read between machines.

**Verdict:** PASS on the code, PASS on the signed read

1. A reply is refused only when all of it holds: a verified sender of this conversation, an active owner on another machine, a real answer of that owner after the person's last message, and the text typed in over there.
2. Every step that is unknown, slow or failed lets the reply out. An older machine that does not know the new question gives no sign of arrival, so there too the reply goes out.
3. The limit of 15 seconds fits into the time the reply route has.
4. The signed read answers for one exact message only and gives its phase and whether the text was typed in, nothing else.
5. Two sentences were asked for in the paper: in practice mode, the default, nothing changes for anybody; and two answers can still happen then, and when the arrival is confirmed only after 15 seconds. Both are in.
