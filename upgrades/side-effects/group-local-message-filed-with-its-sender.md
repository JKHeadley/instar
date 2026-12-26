- **Harm:** when two agents on one computer write to each other, the program filed and confirmed a message under the conversation it named, and only afterwards decided whether it belongs there. If it did not, the message was delivered in another conversation, while the first one already counted as answered. Read in the program on 26 December 2026.
- **Smallest change:** the program decides first and files afterwards. One function makes this decision for the filing and for the delivery. The author of a message is what its own signature proves, or else only the name it states.
- **Left out on purpose:** messages from other computers, the direct route between agents, messages without a conversation, and who may answer whom. No check is loosened.

# Side-Effects Review — Group: local messages are filed with the sender's conversation

**Version / slug:** `group-local-message-filed-with-its-sender`

**Change class:** correction — corrects: observed: a reading of the program on 26 December 2026 showed that a local message was filed and confirmed before the program decided which conversation it belongs to — surface: the delivery of messages between agents on one computer

## Summary of the change

src/threadline/ThreadlineRouter.ts: the two checks that decide whether a message stays in the conversation it names are one function, used before the filing and again at the delivery. The new conversation of a moved message is computed from the message and its sender, so a repeat finds it again when the sender and conversation ownership stay the same. src/server/routes.ts asks this function first and uses the result for everything after it. The record holds the proven key or else the stated name. src/threadline/StandingPeerSend.ts counts older entries that hold only a name. src/threadline/ThreadLog.ts and ThreadlineReapRecovery.ts carry the stated name as a label. The record gets a new field, so docs/canonical-migration-contracts.json goes from revision 7 to 8, with the marker comment in the 13 files it names.

## Composition

The single member is upgrades/side-effects/local-message-filed-with-its-sender.md, with its plain record upgrades/side-effects/local-message-filed-with-its-sender.eli16.md and its release fragment upgrades/next/local-message-filed-with-its-sender.md.

## Decision-point inventory

No new decision. The two existing checks are asked earlier. The reply check gets one exception for entries from before this change: they count only when the newest message is proven and states the same name, and when the older entry has an author field that is absent or repeats the same name, no label and no address in the form of a key.

## 1. Over-block

An answer could need the stricter way although the sender is the same, when an old entry holds a name in the form of a key. This is the safe side.

## 2. Under-block

The routing checks are unchanged. A stated name can link an older entry to the latest verified sender for reply continuity. It cannot establish identity or override a block.

## 3. Level-of-abstraction fit

Simplest sound route: the route, because the filing begins there. Correcting the entries afterwards would leave a moment in which the wrong conversation counts as answered.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli. The decision is made in the server before a session is started.

## 4. Signal and authority

No authority changes. Who may answer whom stays as it is. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The delivery repeats the decision, because a conversation can change hands in between. Messages without a conversation and plain confirmations take the same way as before.

## 6. External surfaces

The local route for messages between agents, the record of a conversation, the confirmation of a delivery and the end of a waiting reply. A record entry can now carry the sender's stated name beside the proven key.

## 7. Multi-machine posture

Only messages between agents on one computer are concerned. Each computer decides for its own messages. Nothing new is shared.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The change puts an existing decision before the filing. It claims no incident. No model is called and no time was measured. The decision reads records that the delivery reads anyway, now once more.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats by itself. One message makes one decision before the filing and one at the delivery.

## Evidence pointers

tests/integration/threadline/local-message-has-one-thread.test.ts, tests/unit/threadline-standing-peer-send.test.ts. No model is called and no time was measured. The decision reads records that the delivery reads anyway, now once more.

## Seen before

- **Searched:** the delivery between agents on one computer, everything that reads a thread's record, and earlier changes of it, on main of 26 December 2026.
- **Found:** an earlier change of December keeps a thread with the signer who started it, and only decides at delivery. This change uses the same decision before anything is filed.
- **Not covered:** the direct route between agents and messages from other computers. They were read and are not changed here.

## Constitution check

One completed run, 113 standards, two possible points, both answered here. No code changed.

- **Older entries from before this change count although they carry no proof.** They are not taken as proof. The exception only decides whether an answer to the newest message may take the ordinary way. That message must be proven, the answer goes to nobody but its sender, and a block on that sender still stops it. The comparison accepts less than the one it replaces. Without the exception some conversations with older entries would need the stricter way once, only because its older entries were written before this change.
- **The conversation can change hands between the filing and the delivery.** Right, and the record names it under failure. The second decision stays on purpose, because a message must never be handed to a conversation that belongs to somebody else by then. In that short moment filing and delivery can still differ, as they can today for every moved message. The change removes the ordinary case and does not claim to remove this one.

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change. It read the code and the public wording on 26 December 2026.

**Verdict:** PASS for code and wording, after one revision.

1. The comparison for entries from before this change was drawn more narrowly, and cases for the other side were added.
2. The routing checks are unchanged. A stated name can link an older entry to the latest verified sender for reply continuity. It cannot establish identity or override a block.
3. Two sentences of the public text promised more than the code does and were replaced.

A later correction of one test, which now signs a new one-time number for each attempt as a real sender does, was read as well and keeps the PASS. Moving the change to a newer base changed none of its lines.
