# Three small repairs

**Change class:** correction — corrects: observed: on 23 and 24 December 2026 the stop gate stopped finished turns 44 times in 23 hours in one session, two machines answered HTTP 403 to three pooled views, and one test file needed a second try in four checks and only one of its last five failed cases kept the reason — surface: the stop gate's check for unkept promises, three views of an agent on several machines, and one test file

These three repairs belong to different parts of the program and share no file. They are tested together, because one long test can serve all three.

## A finished turn is not stopped for two unrelated words

Sometimes an agent writes "I'll do that now" and then stops without doing it. The person waits for nothing. So there is a small check at the end of each turn. If the last message holds such a promise, the agent is stopped once and told: do it, or say plainly that you are done.

The check was too simple. It looked for a word like "I'll" and a word like "now" anywhere in the message, even far apart. "I'll check it tomorrow" at the top and "the page now works" at the bottom were enough. In one session this stopped 44 turns in 23 hours. The agent then had to write one more message, only to say that it was finished.

Now both words must stand in the same sentence, and only the last two sentences count. "I'll build that now" at the end is still caught. If a promise stands further up in a long message, the check no longer sees it.

## Three pool views show the other machines again

An Instar agent can live on several computers at once. Some pages show something about all of them together. One page shows how well the agent's automatic decisions turned out. One lists the single decisions. One lists the other agents it is paired with. To build such a page, the computer you are looking at asks all the others for their part.

It asked by showing its own access token, a kind of password. Each computer has its own token now, so the others said "I do not know you" and gave no answer. On 24 December two of our computers did that for all three pages. The pages still opened, but they left out part of the agent.

There is already a better way to ask. Every computer has a secret signature that the others can check, so no password has to travel. A list says which questions may be asked that way. These three questions were missing from the list, and now they are on it.

Four other questions are still missing on purpose. Two of them lead to an action. For example, a page would show a sign-in link from another computer, but the code you paste back would still be refused. Showing something you cannot finish is worse than not showing it, so those need both halves in one change.

A computer that has not been updated yet refuses the new way, and is missing from the three pages until then. An agent on only one computer notices no change. To undo the change, revert it; nothing is stored differently.

## A failed call in the watch-end test names its reason

One of our tests starts a small watch program and then asks it to do things. On a busy computer the very first request sometimes fails. The test is then tried again, and passes.

We would like to repair that, but the test did not tell us what went wrong. It said only "this is not what I expected". The reason was there, in the answer of the program, and the test threw it away. Of the last five failures we know the reason for one.

Now the test writes down which request failed and what the program said, or that the time ran out. It also gives a request eighteen seconds, not six, in a full test run.

We thought about giving the watch program itself more time. That would not have helped: the pretend watch lasts only a few seconds, so after a slow start the next request would come too late anyway.

So this is a small step. The next failure will tell us what to repair. Nothing that is installed changes.
