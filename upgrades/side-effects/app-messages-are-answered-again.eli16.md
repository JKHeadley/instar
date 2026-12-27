# App messages are answered again, receipts are read and one notice is clear

**Change class:** correction — corrects: observed: on 27 December 2026 a computer was still on the app reply script of 6 November, because no update recognised it as its own and each one only laid a second file beside it; read in the code on 26 December 2026, the notice about a frozen second session offered a release by message although the release route requires a dashboard PIN; on 26 December 2026, read in the shipped code and shown by a failing test, an agent dropped the receipt of another agent as unreadable once it held the keys of that agent in memory; on 27 December 2026 at 02:18 a full test run of a change was red although that change had no part in it — surface: conversations for messages from the app on such a computer and the notice about a frozen second session and receipts between agents and three test files

These four small changes share no file and are tested together.

Your agent answers messages from the phone app with a small script that every update renews. One version from November was forgotten in the list of known versions, so computers with it kept the old script and started no conversation for an app message. Now the next update replaces it.

Sometimes a conversation has a second session on another computer, and the server freezes it so that it cannot do harm. The notice offered to resume it on request, which a message cannot do, and called both by internal names. Now it says which of the two you can close and how, but only when it knows both names for certain.

When your agent writes to another agent, it gets a short receipt back. If it already knew the keys of the other agent, it threw the receipt away as unreadable and sent its message again. Now the receipt is read.

Some tests use a made-up job that is due every minute. When the clock passed a full minute during such a test, the job really started and the test reported a fault that did not exist. That can no longer happen in these three files.

To undo all four, revert the change.

## An update replaces the app reply script of November again

Your agent answers messages from the phone app with the help of a small script. The script lies on your computer and is renewed with every update.

But somebody may have changed that script by hand, and an update should not throw such work away. So the update looks first: do I know this file? It has a list with a kind of fingerprint of every version it ever delivered. If the file is on the list, it is replaced. If not, the update thinks that a person changed it, leaves it alone and lays the new version beside it.

One version was forgotten in that list, the one delivered between 6 and 18 November 2026. Computers that got it then were stuck. Every update took the old script for somebody's own work and left it. And because the server wants to see the current script before it starts a conversation for an app message, it refused to start one.

Now the forgotten version is on the list, and the next update replaces it. The old file is kept as a copy.

So that this does not happen again, a check that already existed for the Telegram and the Slack script now looks at the app script too. It goes through all versions ever delivered and complains if one is missing in the list.

What stays: a script that you changed yourself is still not overwritten. The second file that was laid beside the old script stays where it is; nothing uses it.

To undo the change, revert it. Nothing is stored differently.

## The notice about a frozen second session says what the owner can do

A conversation can move from one computer to another while its old session still has work open. The old session is then asked to finish. If it does not finish in time, it is frozen: it can no longer start work or send messages.

You get one notice about that. On the dashboard both sessions carry the name of the conversation, and only the name of the computer tells them apart. The notice now uses exactly these names and says which one is the working one and which one to close. The dashboard asks before it closes a session, and it closes only the one you chose.

If one of the names is missing, or both computers have the same name, the notice does not tell you to close anything. It says what happened and stops there.

To undo the change, revert it.

## A receipt is read even when we hold the keys of its sender

When your agent writes to another agent, the other agent sends back a short receipt: “message received”. Your agent then knows that it need not send the message again.

This receipt is sent as plain text. If your agent already had the keys of the other agent in memory, it expected encrypted text and threw the plain receipt away. So it believed that its message had not arrived, and sent it again.

Now the receipt is read in both cases. Everything else that arrives as plain text from such an agent is still thrown away.

It works at once with every agent, also with one that has an older version, because only the receiving side changed.

How a receipt is matched to its message is not changed by this repair. That is a change of its own.

To undo the change, revert it.

## A full minute inside a test no longer starts the test its own job

The agent has a scheduler. It looks at the clock and starts jobs when they are due. To check it, some of our tests build a real scheduler with a small made-up job.

In three test files that job was due every minute. A test takes only a fraction of a second, so normally nothing happens. But sometimes the clock passes a full minute just while the test runs. Then the scheduler does what it should: it starts the job. The job changes the stored data, and the test finds something else than it expects.

That happened on 27 December at 02:18. A full test run for another change was reported as failed. We measured the cause with the real scheduler: 20 milliseconds after the full minute the job had started and the stored reminder was gone.

Now the timer cannot start the job in these three files any more. In the test that failed, we let the full minute pass on purpose, every time. So the test shows on each run that the repair holds.

The agent itself does not change.
