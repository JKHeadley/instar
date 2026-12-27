# The Codex delivery reader survives new record kinds and interrupted turns, with a new signed trial

## What Changed

Before: an unknown record, an interrupted turn or a first message inside a running turn ended the reading, and all open messages of the conversation became unknown. After: the reading goes on, and the messages are confirmed. A broken line, a wrong conversation or a turn that ends without having begun still stops it, and that is now reported.

## What to Tell Your User

Where the check is switched on, I notice when a message to one of my Codex sessions was typed but not taken in, and try a second time.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A reader follows the transcript of a Codex conversation and confirms that a typed message was taken in. It stopped at every record kind it did not know, at an interrupted turn, and when the first message came inside a running turn. After a stop every open message of that conversation counted as "unknown", and a message that was typed but not submitted got no second try. Replayed on 2026-12-25 over 142 interactive conversations since 16 December: the reader before this change stopped in all 142, mostly at a record kind that newer Codex releases write. With this change it reads 139 of them from the first message that comes to an idle session, and all 140 that could be tried from a message that comes while Codex is working. The reader is switched off everywhere until its trial has been repeated, so messages to Codex have no confirmation at all today. The old test that wanted a stop at an unknown record kind is turned round to the new rule and not deleted. New cases are in tests/unit/CodexDeliveryObserver.test.ts, tests/unit/InboundDeliveryStore.test.ts and tests/unit/moved-message-not-blocking.test.ts. The change was made in four steps, and 16 new or changed cases failed on the code before each of them: ten for the reading, two for the time limit, one for the leftover copy and three for the early message. With the change, joined with main of 26 December, 756 unit, 10 integration and 12 end-to-end cases pass on Linux, and 141 unit cases and 1 integration case on macOS, some of them the same; none fails and none is skipped. The silent-fallback check, the fixed-wait check and the check that ties the record to the certified files are among them. All 58 lint steps and the type check pass.

**The trial.** The way in is proven: from the server to the Codex conversation. On 2026-12-26 the code of this change (597fea6e) took in 67 of 67 messages in 124 minutes and 13 seconds, each exactly once. None was lost, doubled or wrongly confirmed. Among them were identical and multi-line messages, messages into a running turn, interrupted turns, two restarts of the server and one move of the conversation to a second machine. A reviewer who is not the author counted the records independently and approved the run; the registered machine identity signed it. Two earlier attempts of the same day do not count: the first was void because a notice of the server's own came between the messages, and the second did not pass because it ended 48 seconds before two hours. In both, every message that was sent arrived.

What the trial does not prove is the whole conversation. Two answers stayed in the Codex window and never reached the chat, both to the second of two identical messages. After the move the server told the new conversation to pick up the last step, and Codex did the work of one message a second time, although that message had arrived once. Neither comes from the reader; both are followed up on their own. Two short model calls by which the server summarises a session quoted messages of the trial. They are not conversations and were left out of the count by a rule fixed before the run; with them, the raw count shows 44 repeats. The unit tests use invented transcripts. The trial used real Codex 0.177.3 and two real machines, but throwaway agents, a stand-in for the chat service and test conversations only. It ran without the shared conversation list. It proves that messages come in, not that every answer goes out.
