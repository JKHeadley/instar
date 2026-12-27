# A worker conversation may leave a full Codex, and a journal test counts in place of timing

**Change class:** correction — corrects: observed: on 26 December 2026 the server refused three times to move two working conversations off Codex, because no operator is recorded where only the agent writes; on 27 December 2026 a test about the journal failed once on a busy machine, 638 ms against a limit of 500 — surface: the change of engine of a conversation in which only the agent writes and one test file about the journal of an agent

These two small changes share no file and are tested together.

When Codex runs out, an agent can move its own working conversations to Claude, if the owner has allowed that in writing once. Until now the server said no, because it did not know to whom such a conversation belongs. Now it checks the original message and many other things each time. It is off until it is set up.

A test about the journal of an agent looked at the clock and failed by chance on a busy machine. Now it counts how often the disk is asked, and the right answer is zero on every machine.

To undo both, revert the change.

## A worker conversation may leave a full Codex without a new question

An agent works in many conversations at once. Some are for talking with its owner. In others only the agent writes: a builder reports there what it has done. Each conversation runs on one engine, Codex or Claude, and each engine has an allowance that can run out.

When Codex runs out, a conversation has to move to Claude, or its work stands still. For a conversation with a person in it that is simple: the person may ask for it. For a builder's conversation the server said no, because it did not know anyone it belongs to. It learns that from a first message, and nobody but the agent ever writes there. The owner had allowed such moves in writing, once for all cases, and the server had no way to see that.

Now it can look. The settings say where the instruction stands and which conversations are workers. They cannot say what the instruction is: the server compares the message in its own log with a fingerprint of the one accepted text. Then it checks the rest. Did the owner write it? Has any person written in the worker's conversation? Is every Codex account really at its limit, by a fresh reading? Has the chosen Claude account room? Has anybody chosen the engine since? If one answer is missing, it stays a no.

Just before writing it looks once more, because the owner may have chosen something in that very second. Then the owner's choice stays. Each move is written down with its source, and one step takes it back.

One thing it cannot see: a message that only a switched-off machine has received.

To undo the change, revert it.

## Recording without the disk is counted, not timed

The agent keeps a journal: which conversation runs on which machine, and when that changes. Writing to the disk can take long, and a sick disk may not answer at all. So an entry about a conversation must not wait for the disk. It only joins a queue, and a separate step writes the queue later. (One other kind of entry, which names files, checks those paths on the disk on purpose. This test is not about that kind.)

One of our tests checks exactly that. It makes the disk fail, records 1,000 entries, and so far it looked at the clock: under half a second meant that nothing had waited. On a quiet machine that takes about five thousandths of a second. On 27 December a very busy machine needed 638 thousandths. The test reported a fault, in a run for another change, although the journal had done everything right.

Now the test counts how often the journal asks the disk while it takes these entries. The right answer is zero, on a fast machine as on a slow one. This is also stricter: when we planted a short question to the disk into each recording, the new test reported 1000 instead of 0 at once. After the recordings the same counter must see the real writing, so that a broken counter cannot pass as a good result.

The agent itself does not change.
