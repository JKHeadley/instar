# Tests Of Copied Code Run The Real Code

A test should tell us when the program breaks. Some of our tests could not do that. Whoever wrote them had copied a piece of the program into the test and then tested the copy. If somebody later breaks the real program, the copy is still fine and the test stays green.

In this change those tests start the real thing. One example: a message from Slack should be answered only if it mentions the agent. The old test had its own small version of that rule. The new test sends a real message event into the real part of the program and looks at what happens.

The change also removes tests that say the same as another one. If two tests go red for the same fault, one is enough, and every change we make waits a little less.

A test that was written for a real bug got special care: we put the old bug back into the program once and looked whether the new test turns red. A second reader compared every removed case with the one that still covers it, and asked for three repairs, which are made. The table in the review file shows the covers, case by case.

Nothing changes in the program. If a removed test turns out to be missed, this one commit can be taken back.
