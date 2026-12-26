# Finished browser windows close, and the process list is read once

**Change class:** correction — corrects: observed: between 2026-12-19 and 2026-12-25 the browser clean-up tried 321 times to read the tabs of a finished browser and never once could, and it closes nothing by design; the server read the whole list of running programs twice in a row for one look at a session; on 25 December 2026 an agent that was asked which projects there are left out running ones — surface: the clean-up of browsers an agent opened and the reading of the list of running programs and the guide of agents

These three small changes share no file and are tested together.

Browser windows that an agent opened stayed open for ever, about 0.9 GB each, because the round that should find the finished ones could not read their tabs. It can now. On a development agent it asks a finished window to quit, once and never by force. On every other agent it only notes, as before.

To see whether a session is working, the server read the list of all running programs twice in a row, once with the processor time and once without, and stood still both times. The second list is already contained in the first. Now it reads once and leaves the time out for a question that does not need it.

An owner can ask the agent which projects there are. Projects are recorded in three places, and the guide of the agent named only two of them, so running projects were missing and the answer did not say so. Now the guide names all three, and a topic that has only been quiet is not called paused.

To undo all three, revert the change.

## Browsers an agent opened are read and, when finished, asked to quit

Change class: correction — corrects: observed: between 2026-12-19 and 2026-12-25 the browser clean-up tried 321 times to read the tabs of a finished browser and never once could, and it closes nothing by design — surface: the clean-up of browsers an agent opened

Imagine a workshop where the helper takes a lamp for each job and never switches one off. Someone comes by every quarter of an hour with a list and is meant to write down which lamps are no longer needed. But they cannot read the labels, so they write "unreadable" every time, and the lamps stay on.

Your agent does this with browser windows. For some jobs it opens a normal Chrome. When the job is done the window stays, and each one takes about a gigabyte of memory. The round that should notice this could not read the windows. It used the wrong name for a tab, and it did not hear Chrome say "there are no more".

Now it can read them. And on a development agent it does the next step too: it asks a finished browser to quit.

Before it asks, everything that was checked before must be fine. Nobody has used the computer for five minutes. No sign-in is being repaired. No download is running. No tab holds something typed and not sent. If one of these cannot be read, the browser stays open. Right before the ask it looks once more whether it is still the same browser and whether anybody has used it meanwhile.

It never touches your own Chrome. It asks only for browsers the agent itself wrote down when it opened them. It asks once. A browser that does not quit stays open, and the round says so.

On every other agent nothing is closed; there the round only writes down what it sees. One setting switches the closing off, and reverting the change removes it.

## The server reads the list of programs once instead of twice

Imagine a school with one caretaker who knows who is in the building. Every few minutes the office wants two things from them: "Who is in?" and "Who is in, and how long has each been working?"

Until now the office rang twice. Each time the caretaker walked through the whole building with a list, and each time the office stood still and waited, with the phone in its hand. Nobody else could get through in the meantime.

But the second list already contains the first. If you leave out the column with the hours, you have exactly the answer to "Who is in?".

So the office now rings once and asks for the full list. Whoever only wants the names gets the same list without the hours. Everything else stays: a list counts for two seconds and is then fetched again, and if the caretaker cannot be reached, nobody pretends to have a list.

One thing had to be right: removing the hours must not damage anything else. A program can have a time in its own name, such as "notes 10:30". So only the third column is removed, and only if it really looks like a time. A test holds that in place.

There is one more list with names only, for a place that must never see what a program was started with. It stays separate.

What changes for you: with many sessions open, I stand still a little less often. If the change is wrong, we take it back in one step and I ask twice again, as I do today.

## A project list is taken from all three places that hold projects

An owner can ask the agent: which projects are there? The agent has a guide that says where to look for the answer.

Projects are recorded in three places. The first holds the project records. The second is the list behind the Work page. The third holds older records of single pieces of work, and some of these also stand for a project with its own topic. No single place has all projects.

The guide named only the first and the third, and spoke of them only for the status. In a test on December 25 an agent followed the guide and gave a tidy list. Every name in it was right, but running projects were missing, and the answer did not say that anything could be missing.

Now the guide names all three places. The agent also says in one line that other topics may exist without a recorded state. And it does not guess: when a topic has only been quiet, the agent does not call it paused, because nobody decided that.

Nothing in the program itself changes. Agents that are already installed get the new line with their next update.
