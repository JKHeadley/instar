# A move cut off by a restart keeps its waiting message

## What Changed

If your agent is restarted while a conversation is moving to another machine and the move does not happen, a message that was waiting is now delivered to the conversation where it came back to. Before, it could stay behind without a word.

## What to Tell Your User

A message of yours no longer gets lost when a restart cuts off a move between two machines.

## Summary of New Capabilities

None. This is a correction.

## Evidence

How often a move is cut off by a restart was not measured. The fault was found by reading the code and then shown in a test. One case hands a waiting message over, starts the session manager a second time on the same files, and lets the real check take the move back with the real message list: nothing is typed before the deadline, the waiting message is typed exactly once after it, also when the check runs again, and a message that was already typed is not typed a second time. Only the terminal is a stand-in. A second case lets the other machine take over: nothing is given back and nothing is typed here. The first case fails without the repair.
