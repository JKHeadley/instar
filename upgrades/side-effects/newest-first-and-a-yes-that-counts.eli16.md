# The messages page shows messages, a Yes closes the project, and an empty pattern is harmless

**Change class:** correction — corrects: observed: on 26 December 2026 the page Messages to you opened with a report about delivery and listed no message; a project card asked the owner whether the last open point is true; its Yes only removed the card, the project stayed open and was not asked about again; between 14 and 26 December 2026, 4,456 commands of agents on one machine met a file pattern without a match in zsh, and 3,906 of them gave no error, so the agent went on with a missing or wrong answer — surface: the page Messages to you in the dashboard and the project card of the Chief of Staff in the dashboard and the app and the two hooks at the start of a Claude Code session on machines with zsh

These three small changes share no file and are tested together.

The page "Messages to you" now begins with the ten newest messages from this computer, each with the conversation, who wrote it and when. A tap opens the conversation. If a message still waits to be sent, one short line at the end says so.

A project card asked whether the last point is true, but your Yes only removed the card and the project stayed open. Now "Yes, close the project" closes it, after one more look at all other points. The same card then lets you reopen it.

On a Mac, an agent that looked for a file under two names got nothing at all when one of the names did not exist, mostly without an error. Now it finds the file that exists.

To undo all three, revert the change.

## The page Messages to you begins with the newest messages

A child has a letter box. Every evening the child opens it to see the new letters.

But on the box hangs a big sheet of paper: "The postman lost his bicycle key. Two letters are late. Here is a list of all the streets where the postman had trouble today." The child has to read all of it, and at the end there is no letter, only a door with the words "Letters are in the other room".

The child says: "I cannot repair a bicycle. I only want my letters."

So the sheet comes down. When the box opens, the ten newest letters lie on top, the one from today first. On each stands who wrote it. The child taps one, and the whole letter opens. If the child wants older ones, ten more come up.

And the postman's bicycle? It is the postman's own work. If a letter is late, one small line at the bottom of the box says: "One letter is still on its way."

To undo the change, revert it.

## The answer Yes on a project card closes the project

The Chief of Staff keeps a list for each of your projects: what must be true before it is done. Some points the computer can check. Others only you can judge.

When everything else is done and one such point is left, a card asks you about it. Until now its button said "Yes". You tapped it, the card went away, and you would think the project was closed. It was not. It stayed open, and nobody asked you again.

Now the card says what your answer does. "Yes, close the project" closes it. Before that, the agent looks once more whether all other points still hold. If one of them does not, the project stays open, and the card tells you which one. If the list was changed after the question, your old answer does not count for the new list, and the card says so.

After the close the same card says that the project is closed, with a button to reopen it. "Not yet" works as before: the question comes back in 14 days.

If the agent is waiting for your check-in, your Yes is kept and carried out after it.

To undo the change, revert it.

## A file pattern without a match no longer ends a command

An agent often looks for a file under two possible names at once. On a Mac its commands run in a shell called zsh. There, one name without a match stops the whole command, even when the other name has one.

It is like asking in a shop for apples or pears and being sent away because there are no pears.

Most of the time the agent did not even see an error. It read "nothing found" and went on.

Now the hook that runs at the start of a session sets one option. A name without a match is then handed on as it is, and the program says itself that it does not exist. The other name is found.

The same line is written again when a session continues or is cleared. That does no harm.

One thing to know: a command that deletes one real file and one name without a match used to do nothing. Now it deletes the real file, as it was told to.

To undo the change, revert it.
