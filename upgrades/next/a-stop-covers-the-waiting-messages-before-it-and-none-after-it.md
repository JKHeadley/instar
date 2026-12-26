# A stop drops the messages that were waiting, not the ones written after it

## What Changed

After you stop a conversation, a message you write later is delivered, also if it has to wait first. A message that was still waiting when you stopped is dropped, and a line in that conversation tells you how many there were, so you can send them again.

## What to Tell Your User

Nothing to do. If a message was dropped by your stop and you still want it, send it again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

No live case is counted: the fault was read in the code. After the installation the queue file is read once after the first stop with a waiting message: messages from before the stop stand there as ended by the stop, later ones as delivered. The test runs the real queue with its real file and gives the stop in three ways: with the line of the server that reads Telegram itself, through the real route for forwarded messages, and with the function the app and Slack use. For each way: a waiting message is dropped and reported, a later one is delivered, with one on each side only the later one is delivered, a stop in the moment before typing keeps the message back, the same after a restart in between, and another conversation keeps its message. Of the 46 cases that fail without the repair, 8 are the proof, all in the new test file. The other 38 stand in five older test files and are only a consequence: these files no longer give the queue the removed question, which the old source still asks. They are not counted as proof.
