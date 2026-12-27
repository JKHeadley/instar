# Fewer false findings, new messages are counted in sight, and four test files wait less

**Change class:** capability — ladder: not applicable: two members only take something away, one shows a line and a button that the person taps, one shortens waits in tests, and nothing acts by itself

These four small changes are tested together.

A reviewer that often doubted correct statements is gone.

An ordinary message no longer lands on the list of blockers.

When you open a conversation with new messages, the page keeps their number in sight, and a button jumps to the first new message.

Some of our tests waited for pauses that they do not check. They no longer do.

To undo all four, revert the change.

## The response reviewer that flagged correct claims is retired

An agent reports that a job finished. You need to know whether it actually finished. One specialist tried to answer that question by comparing statements in a draft with results it could see. When it could not see the results, it often questioned accurate statements too.

Instar retired the built-in claim reviewer because it flagged accurate statements too often in testing. The separate checks for completion reports and outgoing messages remain in place.

If your agent ran this reviewer, its findings will stop appearing in new reviews. Earlier records stay available. If your agent had it turned off, you will see no change in how messages are handled.

There is nothing you need to turn on or remove. The update does not replace a guide paragraph that you edited. When the guide is rebuilt, your edits stay in the saved copy of the old guide.

To undo the change, revert it.

## A word match no longer files a blocker by itself

When your agent writes to you “I cannot do this”, a small check reads the sentence first. It reminds the agent: have you really tried? That is useful, and it stays.

The check also did a second thing. It wrote every such message on the list of blockers. But it only looks at words. “I cannot find anything wrong” is good news, and it was written on the list all the same. So the list grew long, and almost nothing on it was a blocker. A real one was hard to find.

Now the check only reminds. If there is a real obstacle after the agent has tried, the reminder shows one ready line that puts it on the list, with the words already filled in. The agent must do that on purpose.

So the list becomes short again: whatever stands there from now on was put there by somebody who meant it. The old entries stay. Nothing is thrown away by this change.

To undo the change, revert it.

## A conversation says how much is new since your last visit

The list of conversations shows a number: so many new messages. You tap on it, the conversation opens, and the number is gone. The page now thinks that you have seen everything. But where did the new part begin? You had to scroll up and look for it.

Now the page remembers the number for as long as the conversation is open. Above the messages it says, for example, "3 new since your last visit". Beside it is a button: "Jump to first new message". One tap brings you to the place where you stopped reading, and the message lights up for a moment.

Sometimes the page knows only a smallest number. Then it says "At least 3 new". If it knows that there is something new but not how much, it says just "New messages".

When very much is new, the first new message may lie further back than the page has loaded. Then the button loads earlier messages and says "Finding the first new message". It loads up to five more pages for one tap. If that was not enough, it asks you to tap again.

Sometimes the messages do not come at the first try. The button then waits, greyed out, and wakes up as soon as they are there.

If the page does not know where you stopped, it shows nothing. It does not guess. And opening a conversation answers no question for you.

To undo the change, revert it.

## Four test files stop waiting for time that none of their checks is about

Before a change to our program goes out, all our tests run. Some of them spend most of their time waiting.

Often that is right. If a message must be sent again after thirty seconds, one test should really wait for thirty seconds. But a few tests wait for a pause that has nothing to do with what they check.

One example: after our program wakes a stuck conversation, it pauses three seconds before it explains to the conversation what happened. A test that checks which steps are tried, and in which order, waited for this pause six times. Now it does not.

Two other tests wait until the program has read its settings once more. The program does that every five seconds. In these tests it now does it four times a second. Outside the tests nothing changes: it stays at five seconds.

We also checked the other side. We broke the program on purpose in several places, and the shorter tests noticed it. One damage they did not notice; the longer tests had not noticed it either.
