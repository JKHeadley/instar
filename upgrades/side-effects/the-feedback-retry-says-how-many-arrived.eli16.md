# The feedback retry says how many reports arrived

When an agent sends a report to the people who build it, the sending can fail. The report is then stored, and a job tries again later. At the end the job says in one sentence what happened.

The server told the job two numbers: how many reports it tried, and how many arrived. The job took the first number and wrote "forwarded". So three tries and no success became "three forwarded".

It is like counting how often you knocked and then saying that is how many people opened the door.

Now the sentence has both numbers, for example: two of three arrived. If nothing was tried, it says so, and no longer claims that nothing is waiting. That matters, because a report can be waiting for its next time.

If the server does not answer or refuses, the job counts as failed.

Agents that already exist get the new sentence with the update, as long as nobody has changed the script.

What does not change: when a report is sent again and how often.

To undo the change, revert it.
