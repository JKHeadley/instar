# Three small stumbling blocks are gone

**Change class:** correction — corrects: observed: reports confirmed on 2026-12-24 and 2026-12-25 (fb-bf1cce04, fb-b6d1bd1a, fb-db851a57, 9978f89d) say that the example for registering work is refused, that each server start blames shipped jobs, and that one notice with an odd origin stops the hourly pass over the attention list — surface: the page of the agent, the start warning about jobs and the attention list

These three small changes share no file and are tested together.

An agent can note which part of a long job is done, so that the next run does not repeat it. The page that explains this had an example with wrong field names, and the server refused it. The example is right now, and a test sends it to the real server.

When the server starts, it reminds of jobs that do not say what they need to know. It also named jobs that come with the product, which nobody there can change. Now it names only jobs that the agent or its owner has made.

The list of notices for the owner is tidied every hour. One notice with an oddly saved origin could stop that for the whole list. Now the tidying goes on past it, and the odd notice stays in the list.

To undo all three, revert the change.

## The example for registering work is accepted

Some jobs go through long lists, for example of messages or files. So that the next run does not start from the beginning, the job can note what it has done. The agent has a page that shows how to write such a note.

The example on that page was wrong. It used names for the fields that the server does not know. An agent that copied it was refused, and nothing was noted. The next run then did the same work again, or the agent gave up on the notes.

It is like a form with the lines "first name" and "street", while the instructions say: write your shoe size and your favourite colour.

Now the example has the right lines: the name of the job, how long it took, how many things were found and how many were done.

So that page and server do not drift apart again, a test takes the example straight from the page and sends it to the real server.

Agents that already exist get the right page with the next update, because it is written again each time.

What does not change: the server, and what the notes are good for.

To undo the change, revert it.

## A server start no longer blames shipped jobs

An agent has many small jobs. Some come with the product, others are made by the agent or its owner. When the server starts, it looks through the jobs and warns if one does not say what it needs to know about the agent and about safety.

That warning is a good reminder for somebody who has just made a job. But it also named jobs that came with the product. Nobody at the agent can change those, so the warning came again at every start and helped nobody.

There was a list of names that should be left out. It was kept by hand, and new shipped jobs were not added to it.

It is like a landlord who puts a note on the door of every tenant about the broken lamp in the hall, which only the landlord can repair.

Every newer job already carries a mark that says where it comes from. Now that mark decides. A job from the product is not named. A job of your own is named, even if it has the same name as one of ours.

Old jobs without a mark are still judged by the list.

What does not change: how the jobs run, when they run, and the reminder for your own jobs.

To undo the change, revert it.

## One odd notice no longer stops the hourly tidying

Your agent keeps a list of things it wants to tell you. Once an hour the server tidies it. It merges notices that say the same. It closes those that are done. It lets very old ones expire.

Each notice says where it comes from, for example "monitor". Some program had once written not a word there but a small bundle of data. The tidying looked at the first letters of the word. A bundle has no first letters, so the program stopped with an error.

It is like a mail sorter who finds one envelope without a readable sender, puts down everything and goes home. The next hour he comes back, finds the same envelope, and goes home again.

Now such an envelope counts as "sender unknown". It stays in the list, and the sorter goes on with the others.

The odd notice itself is not changed and not deleted. If nobody touches it for two weeks, it expires like any other notice without a known sender. Before it could not expire, because the tidying never got that far.

What does not change: which notices are shown to you at once, and when a notice counts as done.

To undo the change, revert it.
