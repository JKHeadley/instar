# A started script leaves the waiting list, an anonymous group admin gets an explanation, and a test stops waiting

**Change class:** correction — corrects: observed: a script still appeared to be waiting for room after the scheduler had started it (16 December 2026); a post by an anonymous group admin was recorded as a request to join under the number all such admins share (seen 10 December 2026); one joined end-to-end test took 50.3 seconds in each of eleven runs, mostly waiting for real time to pass (25 December 2026) — surface: the list of delayed jobs and a post in the Telegram group by an anonymous admin and the test of supervised jobs

These three small changes share no file and are tested together.

A script could start its work and still appear to be waiting for a turn, and that old entry could come back when the agent restarted. The waiting list now drops the script as soon as it starts, and every other waiting job keeps its place.

If you post in your Telegram group as an anonymous admin, your agent now asks you to send the message again as yourself. Before, it took you for a stranger and sent a request to join. In a group that is open to everybody it no longer answers anonymous admins, because all of them share one number and it cannot tell who is writing.

One test of supervised jobs spent most of its fifty seconds waiting for real clocks. It now moves the clock itself and takes about twenty seconds, with the same checks as before.

To undo all three, revert the change.

## A started script leaves the waiting list

When there is no room to start a scheduled job, the scheduler can save its place in a waiting list. Saving the list matters because the agent may restart before there is room. After a restart the scheduler can pick up the work that was still waiting.

On 16 December a script got its turn and started, but its entry stayed on the saved list. A later check could still count the script as waiting. A restart could even put the old request back in the queue. The record no longer described what was happening.

There are two ways to start a script. The scheduler can run the script directly or ask a separate runner to do it. Both now end the saved wait when they start a job from the queue. Starting a script for a different reason leaves the waiting list alone.

If another job still needs room, its entry and the time it began waiting are kept. Once the last waiting job starts, the scheduler can stop checking for room. The result of the script is recorded separately when the work finishes.

To undo the change, revert it.

## An anonymous group admin gets an explanation

In a Telegram group an admin can hide. Then the group itself appears as the writer, and nobody sees which person it was.

Telegram also has to give such a post a number for the writer. It uses one and the same number for all hidden admins, in every group in the world.

The agent did not know this. It saw a number it had never met and thought: a new person. It told them that access is managed by an admin and sent the admin a request to approve.

That was confusing, because the hidden writer often is the admin. And it was risky. Whoever approved the request did not let in one person. They let in everybody who hides in this way.

In a group that is open to everybody it went further. There the agent noted the shared number as the person in charge of the topic.

Now the agent looks at this first, before it asks whether somebody is allowed. If the group is the writer, it says in the same topic: Telegram shows me the group name instead of yours. To talk to me here, send the message again as yourself. It says so at most once a minute in each topic, and does nothing else with the message.

Some things a hidden admin does are not messages: to pin something, or to make or rename a topic. The agent goes on learning these, without an answer.

One thing changes for open groups. There an anonymous admin could talk to the agent until now. That ends, because the agent cannot know who it is talking to.

To undo the change, revert it.

## A test of late answers no longer waits for real time

On 25 December 2026, a joined end-to-end supervision test took about 50 seconds because two of its probes waited on real clocks. One probe waited for the provider timeout even though the case only needed to prove that the production worker requested its 15 second limit. The other started a provider call whose answer arrived after the 16 second lease, so the test used a real 16.5 second delay. Eleven runs on the Mac mini took 50.3 seconds each; one full run on the M5 took 50.276.

The test now gives the timeout probe an AbortSignal that the test can abort with the platform TimeoutError reason. It records and checks the same 15,000 millisecond request, so the production limit remains visible. For the late probe, the scheduler starts on the real clock and the test waits until the mocked fetch has actually started. Only then does it move Date.now forward by 16,500 milliseconds, resolve the answer, and observe the row while that moved clock remains active. The lease expiry and late audit paths therefore remain real.

The test still travels through the real server, scheduler and worker. It still checks an unchecked provider-timeout row with no verdict, a failed timeout audit, a late audit that keeps its verdict, no spawned session and the 90 second case limit. No program file changed and no expectation was removed. One new expectation checks the exact timeout value. A scratch red version removes the lease comparison from settleCall. That version fails the late-row assertion because the answer would wrongly become the row verdict.

To undo the change, revert it.
