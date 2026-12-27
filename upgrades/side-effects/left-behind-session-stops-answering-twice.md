# A session left behind by a move no longer gives a second answer: side effects

**Change class:** correction — corrects: observed: on 25 December 2026 at 14:13 a session left behind on one machine answered in a conversation that had already moved to another machine — surface: src/server/routes.ts, POST /telegram/reply

Tier 1. Runtime file: src/server/routes.ts, src/core/poolRouteGet.ts, src/core/ForwardedTopicContext.ts, src/core/StandDownRegistry.ts, src/commands/server.ts, src/core/SessionRefresh.ts. Test file: tests/integration/standdown-leftover-reply.test.ts, tests/integration/session-refresh-dead-topic-route.test.ts, tests/unit/telegram-reply-bounded-outcome.test.ts, tests/unit/pool-route-get.test.ts, tests/e2e/standdown-lifecycle.test.ts.

- **Harm removed.** On 25 December 2026 at 14:13 a session left behind on one machine answered in a conversation that had already moved to another machine, so the person had two answers. The refusal for such a session depends on an entry that a periodic check writes later. Until then nothing holds its reply back.
- **Smallest change.** One question more in the reply route, asked only when no entry exists: is the sender a verified local session of a conversation that another machine owns, has the session there answered the last message, and has it received this text? Only three times yes holds the reply back.
- **Left out on purpose.** The switch and practice mode, the periodic check and its entries, the tool half, notices of the server, replies without a session credential and prepared sends. In practice mode nothing is read, handed over or refused.
- **Over-block and under-block.** Over-block: a receipt in unusual words counts as an answer; the held-back text is with the other session. Under-block: an unknown author, a slow or silent machine, or a busy session over there lets the second answer out.
- **Failure.** Every error, unknown answer and time limit lets the reply out. If the text arrived over there after the limit, both have it; the handed-over message says that it may also have been sent.
- **Does the server wait?** Only a reply of a left-behind session waits, for 15 seconds at most. All other replies stop at the first condition, without any read.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several machines. The leading machine reads its own log and the recorded author; any other machine asks all of them, and one that does not answer lets the reply out. With one machine nothing is asked.
- **External surfaces.** The person sees one answer instead of two. The left-behind session sees a refusal that says its text was handed over. A refused restart ends with what to do next.
- **Rollback.** Revert the change. Nothing is stored. At once and without a revert: practice mode of the existing stand-down switch, which refuses nothing.
- LIVE: practice until the owner answers, asked from 6 January 2027, because the approved design reserves this switch for the owner.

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

## Framework generality

The question is asked in the server, in front of the send. It does not depend on claude-code, codex-cli, gemini-cli or another framework.
