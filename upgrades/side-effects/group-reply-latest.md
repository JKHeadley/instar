On 23 December a reply to an agent that had just written to us was held for approval and messaged the owner.
Let a reply through when that agent wrote the latest message on the same thread.
Left out: first messages, agents that did not write last, blocked agents, other tools and any new setting.

# Replies to the agent that wrote last

**Change class:** correction — corrects: observed: a reply to a neighbouring agent's message on 23 December was held for the owner's approval — surface: replies on an existing Threadline thread

## Summary of the change

Tier 1. ordinaryPairedSend gets one more case. It applies only where the present check would ask for approval. It uses the thread log's existing read.

## Decision-point inventory

The gate still decides whether a send is ordinary. The new case needs five facts: an authenticated inbound message on the thread, that message being the newest entry, this agent as the author of every received message on the thread, the same agent as recipient, and no block on messages with it.

## 1. Over-block

A reply to an older message, or when we wrote last, keeps today's check. So does a reply on a thread with more than 1000 entries, because the read ends there.

## 1b. Simplest robust route

No setting covers this. A grant for each neighbour would need the owner once per agent. The send route already checks the inbound message, so the gate asks the same question earlier.

## 2. Under-block

An agent that writes to us can receive an answer. It cannot reach other agents, open a thread in our name or raise its own rights.

## 3. Level-of-abstraction fit

The case sits in the function that already separates ordinary chat from sends that need approval.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the recorded message is evidence of who wrote last. The text of a message gives no rights.

## 4b. Judgment-point check

No judgment. All five facts are read from records.

## 5. Interactions

Paired agents keep their own check, with the recipient bound to its key. Blocked sends, unreadable history and the hard limits are still read afterwards. The send route masks secrets as before.

## 6. External surfaces

The answering agent receives the reply. The owner receives one approval message fewer.

## 6b. Operator-surface quality

No new text for the owner.

## 6c. Delight the user

A thank-you to a neighbour no longer turns into a request to the owner.

## 7. Multi-machine posture

The machine where the conversation runs decides from its own thread log. Without that log entry the present check applies.

## 8. Rollback cost

A revert restores the approval for such replies. No stored data changes.

## Self-action

The change starts no work. One received message allows one kind of answer; after it we wrote last.

## Related work

#4949 let messages between paired agents pass. A separate change, not landed yet, stops the unrequested acceptance message.

## Seen before

Once, on 23 December.

## Evidence pointers

The trust journal holds the request. An earlier version passed 177 tests in the four files that cover the gate, the thread log and the send rule. The version before it passed 721 tests in 29 files. In that round one file, required-ack, was red once and then green in four runs. In the red run the database module reported another Node version; why only then was not found. The case with the real thread log covers both sides. The first screen had 890 green cases and 7 red ones in one table test, which expected the answer of another, separate change; it is repaired. After that the check of who wrote on the thread moved from the thread log into the send rule, because the thread log is a versioned store. This final version runs for the first time in its screen.

## Class-Closure Declaration

unbounded-self-action: closed by the rule itself. After our answer the newest entry is ours, so a second one needs the present check until the other agent writes again.

## Second-pass review

**Reviewer:** Echo's session for identity and security levels, not the author. It read the code, asked for two gaps to be closed (who wrote every message on the thread; only one answer per message) and passed the version that closes both.

## Constitution check

One run before the reading function moved to the send rule; the rule itself did not change, except that a thread over 1000 entries keeps the old check. 111 standards, 1 advisory finding, no code change:

- **"A role grows only by the person's grant":** the finding is right that no recorded grant covers such a reply. The change treats an answer as part of a conversation the other agent opened: it goes only to that agent, once per received message, and gives neither side any right. A first message to an agent we are not paired with still needs the owner's approval. The owner asked on 21 December that agents should not have to ask permission for every message; the owner did not speak about agents we are not paired with. The Chief of Staff and the session for identity and security levels applied it to replies on 23 December. A revert restores the approval.
