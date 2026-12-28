# Before asking the owner again, the agent sees what he answered before: side effects

**Change class:** capability — ladder: not applicable: it only shows the agent an earlier answer of its owner before a question goes out, blocks nothing for good, and every fault lets the message go out

Tier 1. Runtime file: src/core/answeredBefore.ts, src/server/routes.ts, src/server/AgentServer.ts, src/memory/TopicMemory.ts, src/memory/ConversationEmbeddingIndex.ts, src/core/componentCategories.ts, src/data/llmBenchCoverage.ts, src/data/provenanceCoverage.ts. Test file: tests/unit/answered-before.test.ts, tests/integration/telegram-reply-answered-before.test.ts, tests/e2e/answered-before-alive.test.ts.

- **Harm removed.** An owner was asked for something he had settled days before, sometimes in the same conversation. The answer stood in the stored messages, but nothing looked there before the question was sent.
- **Smallest change.** When a live reply asks the owner something, the server looks for the closest earlier messages of the agent that he answered, by meaning, over the index the conversation search already keeps. One small judgement names the one that asked for the same thing. The message then comes back to the agent once, unsent, with his words, their day and number, and what seems different. The agent acts on them, or sends the question with one sentence about what is different now.
- **Left out on purpose.** The review of outgoing messages and its prompt, who may send, every approval, and questions between agents. A standing permission that answered no similar question can be missed. Approval cards follow with their own change.
- **Over-block and under-block.** Over-block: a message that only looks like an earlier question comes back once; the agent sends it again with one sentence. Under-block: a request without any asking word, a general permission without a similar question before it, and an answer given on another machine are not seen.
- **Failure.** No index, no model, a fault, or no verdict five seconds after the review: the message goes out as before.
- **Does the server wait?** At most five seconds after the review, which runs at the same time.
- **Layer and authority.** No authority changes. The hint decides nothing: the agent reads the earlier answer and may still ask with one sentence about what is different. An earlier answer is shown, never carried out by this change. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks in the messages and the index it holds itself. A machine without that index sends as before. Nothing new is stored or passed to another machine.
- **External surfaces.** No page and no setting. A new advisory for the sending agent under the rule name B28_ANSWERED_BEFORE, answered with metadata.toneAdvisoryAck and one sentence in metadata.toneAdvisoryAckReason.

Where the effect can be read: every hint is one [tone-gate] line in the server log with the rule B28_ANSWERED_BEFORE and pass false; every message sent all the same is one such line with advisoryOverridden true and its sentence in overrideReasonHead. A message that was rewritten because of the hint also carries advisoryOverridden, but with an empty sentence; who counts overrides counts only lines with a sentence. The questions sent stand in the message store; the asking words of the module count them.
- **Rollback.** Revert the change. Nothing is stored in a new place.
- LIVE: on with the installation, wherever the search by meaning is on.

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

## Framework generality

The look is in the server, before a message is sent, so it is the same for claude-code, codex-cli, gemini-cli and every other framework.
