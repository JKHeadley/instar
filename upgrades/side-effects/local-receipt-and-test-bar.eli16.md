# A message that a neighbouring agent already has is not repeated, and a bar for new tests

**Change class:** correction — corrects: observed: in December 2026 an agent on the same machine reported many unconfirmed messages that had in fact reached a running session; on 26 December 2026 nineteen test files were counted that tested a copy of the code or nothing of ours — surface: messages between two agents on one machine and the testing standard for contributors

These two small changes share no file and are tested together.

When your agent writes to another agent on the same computer, it now learns when a running session there has the message, and does not send it again. A message that still waits for a session is sent again as before.

Every change waits until all tests have run. Now a short rule says when one more test is worth its place: it names a fault that no other test catches, and it runs the real program.

To undo both, revert the change.

## A message a neighbouring agent already has is not sent again

When your agent writes to another agent on the same computer, the other side says “accepted” at once. That only means that the message is in the house. Whether a session really has it is decided a little later, and until now nobody told the sender.

So the sender assumed the worst. After some hours it sent the same message again, and later once more. The other agent read the same thing several times.

Now the other server sends one short receipt as soon as a session has the message. It holds only the number of the message, and it must be signed by the agent the message went to. The sender then stops repeating that message.

The receipt is not an answer. If the other agent takes every message and never replies, you are still told, at the same time as before.

To undo the change, revert it.

## The bar for a new test

Every change to our program waits until all our tests have run. So each test costs a little time, again and again. That is fine if the test would notice a real fault. Some of ours could not.

We found tests that had copied a piece of the program into themselves. They checked the copy. If somebody broke the real program, they stayed green. Others checked the same thing as a test beside them.

This change writes down when a new test is worth its place. It should name a fault that no other test would catch. It should run the real program, not a copy. If there is already a test file for that part, the new case goes in there. And it should not sit and wait for real seconds if a controlled clock proves the same.

A repaired bug always gets a test that fails without the repair. That was asked for by the owner in March and stays the first rule: it is the fault the test names.

Some tests are always kept, whatever they cost: those that guard against losing data, money, access or messages, those that keep somebody out who has no right, those for secrets, and the one that walks the way a real user goes.

This change removes no test, and a removal is always its own change with its own reading. Nothing in the program changes.
