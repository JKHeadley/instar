# The undelivered list no longer stops the server, and temporary files stay local

**Change class:** correction — corrects: observed: on 26 December 2026 one request for the list of undelivered messages held the server for 13.9 seconds; on 25 and 26 December 2026 one computer kept unfinished Git files of 0.4 to 1.25 GB after eleven server starts; a prompt that ran out of time reported the general limit although the caller had set another one — surface: the request for the list of undelivered messages between agents and the synchronisation of an agent between its computers and the error text of a prompt that did not complete

These three small changes share no file and are tested together.

Messages between agents that could not be delivered go into a folder. Asking for that list made the server read every file before it did anything else, once for almost fourteen seconds. Now it reads a few files, answers whoever is waiting, and goes on. The list itself is the same.

An agent on more than one computer hands its files over with Git. The folder for temporary files was missing from the list of what stays at home. One very large temporary file was probably packed again at each start and left half a packet behind each time. Now the folder stays on its own computer.

An agent sends a prompt and waits for the answer. A task can set its own limit for that wait. If the answer did not come in time, the error in the log named the general limit even then. Now it names the limit that applied. Every task waits as long as before.

To undo all three, revert the change.

## The list of undelivered messages no longer stops the server

Agents send each other messages. When a message could not be delivered in time, it goes into a folder of its own, and it stays there for thirty days. There is a request that shows this list.

On a busy installation the folder can hold many files. The request read them all, one after the other, before the server did anything else. On 26 December 2026 that took almost fourteen seconds. In that time nobody got an answer from the server, no page loaded and no message was passed on.

The inbox once had the same fault, and there it was repaired: it reads a few files, lets the server answer whoever is waiting, and then reads the next few. The list of undelivered messages now uses exactly this reader. The two share it, so there is less code than before.

What comes back is the same. The newest is first, the filters work as before, and a page is the same page. A broken file is left out, as before. A file that the clean-up removes in the middle of the reading is left out too.

Reading the whole list still takes time. The difference is that the others no longer have to wait for it. One small part remains: when somebody asks for everything without a limit, the finished list is still put into one text in one go. That is far shorter than reading the files, but it is not nothing.

To undo the change, revert it.

## Temporary files stay on their own computer

Some people let their agent run on more than one computer. So that every copy knows the same things, the agent hands its files over with a tool called Git.

Not every file is worth handing over. Logs stay where they were written, and so does the installed program. There is a list for that.

One folder was missing from the list: the one for temporary files. Things lie there that a single computer needs for a moment and then throws away. Usually they are tiny, so nobody noticed.

On one computer a very large file had been left there, more than a gigabyte. The tool probably tried to pack it again at every start of the agent, ran out of time, was stopped, and left half a packet behind. We read this in the code and did not measure it. After eleven starts, about ten gigabytes were gone.

Now the folder is on the list. The tool no longer looks at it, whether the folder is new or a file in it has changed. A file next to the folder with a similar name is still handed over as before.

The half packets that already exist are not removed by this change. We also say openly what we have not measured yet: that this one file was the whole reason. The computer concerned is read again after the update.

To undo the change, revert it.

## An error about a prompt names the wait that applied

An agent sends a prompt and waits for the answer. There is a general limit for that wait, and a single task can set its own, shorter or longer one.

If the answer does not come in time, the agent writes an error into its log. The error named the general limit, even if the task had set its own. A task that gave up after two minutes could claim to have waited ten.

Now the error names the limit that really applied. Nothing else changes: every task waits as long as before, and a prompt that takes too long still ends in the same way.

This helps whoever looks for the cause of a slow or lost answer, because the number in the log now leads to the setting that mattered. Older lines in the log keep the number they were written with.

To undo the change, revert it.
