# The Work and Devices pages show what is really so

**Change class:** correction — corrects: observed: on 26 December 2026 seven paused projects were missing from the Work page, so their owner could not choose there which one starts again; on 26 December 2026, in Chrome with made-up devices, the Devices page said "Removed." while the device was still active; two members change no behaviour — surface: the project list of the Work page and the Devices page of the dashboard

These four small changes share no file and are tested together.

The Work page shows the projects of an agent. Projects at rest that no progress check follows were missing from it, so nobody could look through them and choose which one starts again. Now they stand in one closed line at the end of the list, "Paused" with their number. Open it and each project shows its name and since when it rests. For older pauses that day was never kept; the row says so.

When you remove a device on the Devices page, it now says "Removed." only when that is confirmed. If the removal is still open, the page tells you what is missing. If the owner has to confirm it, the row says so and you can check again, which does not ask the owner a second time.

One test starts a small shell that only sleeps and checks that exactly one is found. It sometimes took a short-lived copy of the shell for the sleep and reported a fault that did not exist. The test now waits for the sleep itself. The agent does not change.

When your agent sends a message to another agent, its server checks the request, sends the message and answers. The answer was written straight into the web response, so no other part could use it. Now it is worked out first and written afterwards. You notice nothing of this; it prepares a repair.

To undo all four, revert the change.

## The Work page lists paused projects too, in one line that opens

An agent keeps a page with all projects of its owner. Projects at rest that no progress check follows were missing from it. So the owner could not look through them and choose which one starts again. Now they stand in one closed line at the end of the list: "Paused", with their number. Open it and each project shows its name and since when it rests, on a phone too. From now on the agent writes down the day when a project is paused. For older pauses that day was never kept; the row says "Pause date unknown" until someone enters the day they know. Nothing is started, stopped or asked by this. Running and finished projects are shown as before, and when no project is paused, the line does not appear at all.

To undo the change, revert it.

## A removed device is called removed only when that is confirmed

The Devices page shows the phones and computers that can reach your agent. Next to each one is a Remove button, for example for a phone you lost.

Until now the page said "Removed." as soon as the agent answered without an error. But the agent has two answers that mean "not yet". Either no machine holding that phone has confirmed the removal, or the owner must first say yes in their private chat. In both cases the phone still works, and the page told you it was gone.

Now the page reads the answer. It says "Removed." only when the agent confirms it and a fresh look at the list shows that same device as removed. If no machine has confirmed, you see the reason and can press Remove again.

If the owner was asked, the row says "Not removed yet. The owner was asked." Its button is then called Check again. It only reads the list, because every new press on Remove would send the owner another question. After you reload the page, Remove is there again, in case the owner said no.

The question before the removal no longer promises that the device stops "at once".

To undo the change, revert it.

## A test about running shells waits for the sleep itself before it counts

The agent closes work sessions that nobody uses any more. Before it does so, it looks whether something is still running inside. One test checks this look with a real session: it starts a small shell that does nothing but sleep, and then checks that exactly one running shell is found.

Before the check the test waits until the shell is asleep. It recognised that by looking for a child of the shell whose text contains the words "sleep 60".

A shell that starts a program first makes a copy of itself, and the copy then turns into the program. For a short moment the copy still shows the text of the shell, and that text contains the same words. The test first counts the shells and then looks for the sleep. If the copy appeared just between these two looks, the test thought the shell was already asleep. It then counted two shells where it expected one, and reported a fault that did not exist.

That happened on 26 December in a full test run of another change, which only changes some wording. Such a false alarm costs time: somebody has to read it, find the cause and repeat the run.

Now the test waits for a child that is the sleep and nothing else. If the sleep never starts, the test still fails.

To be sure about the cause, we made the copy appear between the two looks on purpose and stay for two seconds. The old test then fails, and the new one passes.

Nothing changes in the agent itself.

## The server works out the answer to a message sent to another agent before it writes it

When an agent asks its server to send a message, the server checks whether the request is allowed, chooses the existing delivery route, records what happened and answers the caller. The handler used to write that answer directly into an HTTP response. Another existing part of the server needs to reuse the outcome while keeping those same checks. Pretending to be an HTTP response is fragile: a missing status update can turn a successful send into an apparent failure.

This member separates only the final writing step. The existing handler now returns two ordinary values: the response status and its body. The HTTP adapter writes those values. It still uses the real response for cancellation and finish callbacks, so a caller closing its connection has the same effect. Advisory text and the response for an incorrectly honored new-thread request are applied in the same order.

Nothing new is allowed or refused. No reference is added to a message, no delivery row changes its meaning, and no setting or stored record changes. The existing session-reply caller is unchanged. Four positive comparisons and the unchanged caller tests check the separation before the following behavior repair is considered.

To undo the change, revert it.
