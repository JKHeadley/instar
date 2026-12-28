# Projects say what they wait for, and an agent keeps its recent work

**Change class:** correction — corrects: observed: some projects had no status in Chats, the summary of the recent work was thrown away in conversations without an owner message, and one port test failed without a cause in the change — surface: project rows in Chats and Work, the recovery text after a shortening, and three port tests

These three small changes share no file and are tested together.

In Chats a question for you could hide what the project itself was waiting for, and a project that stood still could look as if it was moving. Now the status has a line of its own, for example Waiting on us until Friday, and the question keeps its link below. If nothing is known, the row says Unknown.

When a long conversation is shortened, the agent goes on from its summaries. If the owner had not written there, the summary of the current work was thrown away, although it had been written already. Now it is kept, with a line that says it does not stand for what the owner wants.

Three tests asked the computer for a free port, gave it back and expected to find it free. In between another program could get it, and the test failed although nothing was wrong. They now take ports from a range that the computer does not hand out by itself.

To undo all three, revert the change.

## Show project status beside questions and single chats

In Chats, you can now see what a project is waiting for even when it also has a question for you. For example, if the team plans to follow up on Friday, the project can say “Waiting on us until Friday” with a separate “View question” link underneath. Tap that link to open the conversation with the question.

Previously, a question could hide the project status. A project that was waiting could look as though work was still moving. The list now uses the explanation supplied by the project, including when it has been quiet. If no status is available, the list says “Unknown” in grey.

On a phone, open Work to see the status below each project name. If a project reports that it is finished but nobody has confirmed it, you can still read that beside its name. That report alone no longer puts a warning on the Projects heading when you fold the section. A warning that needs attention has room to wrap below the heading.

To undo the change, revert it.

## A conversation without an owner message keeps its summary of the recent work

A long conversation has a story, and the agent keeps short summaries of it. One of them says what is being done right now. When the conversation gets too long and is shortened, the agent reads the summaries and goes on.

The agent is not allowed to decide what a conversation is for. Only the owner can do that. So as long as no message of the owner has been processed, everything the agent writes about the conversation is refused.

That was right for the purpose, but too much was refused. The same text also said what the agent was working on, and that was thrown away too, every time, although it had already been written. After a shortening the agent was told that there was no summary.

Now this one part is kept. It stands under a line that says: this comes from the work of the agent alone and says nothing about the purpose. As soon as the owner writes, his words decide what the conversation is for, and the note is gone. The note is never shown to the model when it reads the words of the owner, so it cannot slip into the purpose.

To make the summary name the work, the agent's own last three sentences or paragraphs are read along with the results of its tools. Passwords and keys are taken out first.

To undo the change, revert it.

## The port tests take ports from outside the usual range of the system

Every agent on a computer needs a number of its own, called a port, under which other programs reach it. The agent has a small part that finds a free one, and tests check that it does so correctly.

Three of these tests worked like this: they asked the computer for any free port, gave it back, and then expected the agent to find exactly this port free. Between giving it back and looking again there is a short moment. The computer hands out ports from the same range to every other program, so in that moment another one can get it. Then the test says that no free port was found, although the agent did everything right.

On 28 December 2026 this happened during a full test run in which many tests worked at the same time. A trial on the same day, under a much heavier load than a test run, showed that it does happen: some of the ports given back belonged to somebody else a tenth of a second later. From a lower range, which the computer does not hand out by itself, it was none.

The three tests now take their port from that lower range, with a helper that other tests use already. The agent itself does not change, and nobody who uses it notices anything.

One thing stays open: the record of that day does not say how long the test ran, so a time limit in the search could also have been the reason. If the failure comes back, that is where to look.
