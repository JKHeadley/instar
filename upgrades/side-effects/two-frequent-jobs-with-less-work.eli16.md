# The server does two frequent jobs with less work

**Change class:** correction — corrects: observed: on 25 December 2026, with many sessions open, the start of one terminal program per session every five seconds took about a quarter of the time the server spent in blocking calls; 130 and 157 full reads of the archive of learned things in five minutes on 25 December 2026, two of three only to save a note of less than 1 KB — surface: the time the server has to answer when many sessions are open and the comparison of learned things between machines

These two small changes share no file and are tested together.

Every five seconds the server of your agent looks whether each open conversation is still alive. It started a small program for every single one, which cost it a noticeable part of its time with many conversations open. It now asks once for all of them. That answer can only say that a conversation is alive; if one is missing in it, the server asks for that one alone, as before.

When your agent runs on several machines, they regularly compare what each has learned. For every small note about that, the server used to read its whole archive again. Now it reads only the notes. What is compared, how often, and every check of the archive stay the same.

To undo both, revert the change.

## The server asks once whether its sessions are alive

Imagine a caretaker who wants to know every five seconds whether anybody is still in each of many rooms. Until now he walked to every door, knocked, waited for an answer and walked back. Each walk is short, but there are many of them, twelve times a minute, all day long. While he walks he cannot do anything else.

Yet there is a board in the hall that shows for every room whether somebody is in. Reading the whole board takes as long as one knock on one door. So he now looks at the board first.

The rooms are the open sessions, the caretaker is our server, and the board is one question to the terminal program that lists all sessions at once.

The board has one limit on purpose: it may only say "somebody is in". If a room is missing on the board, or if it looks empty there, he still goes to the door and knocks as before. Only the knock decides that a room is empty. This matters, because a session that is judged to have ended gets closed in our books, and that must never happen because of a quick look.

If the board cannot be read at all, he knocks on every door, exactly like today. So the worst case is the old cost.

There is a second walk per room, to read what is written on the screen there. It stays as it is. It can be looked at later, when we have measured what this step brings.

If something is wrong with the change, we take it back in one step. Nothing is stored.

## A note about another machine is saved without reading the whole archive

When your agent runs on several machines, they compare every fifteen minutes what each has learned and put away. They do it page by page. Before a page is asked for, and after it has arrived, the server writes a short note: how far have I come with this machine, and when may I ask again.

The archive itself is a file of more than two megabytes, and every time it is read all its entries are checked. The short notes have had a small file of their own for some weeks. But to write one, the server still read the whole archive first. That is like fetching the whole ledger from the cellar each time to put a tick on a slip of paper that lies on the desk.

Now the server takes the slip from the desk. Only when the slip is missing or unreadable does it go to the ledger, as before. Nothing is lost by that: whoever reads the notes still puts both together, so a machine noted only in the archive stays known. And before the first question to another machine the whole archive is still read and checked, so a damaged one still stops everything.

To undo the change, revert it.
