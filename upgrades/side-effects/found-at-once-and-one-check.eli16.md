# Recent messages are found at once, and a check needs no agent program

**Change class:** correction — corrects: observed: the server stood still for a moment after a message of the owner; and on 29 December 2026 the hourly check of the main line was red for the single reason that its computer has no agent program — surface: reading the messages of a person in a span of days, and one automated check of the work board

These two small changes share no file and are tested together.

Each time you wrote a message, the server went through everything you ever wrote to find your messages of the last two days. Now it finds them at once.

One of our own checks failed every hour because a rented computer has no agent program, although the check does not need one. It now brings a small one of its own.

How to undo each one stands in its section.

## The messages of a person from a few days are found at once

When you write a message, the agent looks at what you wrote in the last two days. That helps it notice when you had to say something twice.

Your messages stand in one large table. Until now the database could find them by person, but not by person and day together. So it fetched everything you had ever written and looked at the date of each message. The longer you use the agent, the longer that took, and meanwhile the server could do nothing else.

Now the table has an index by person and time, like a register in a book. The database goes straight to the two days and stops there. It finds the same messages as before.

The index is built once, when the server starts with the new version. That took a third of a second in a trial with 60,000 invented messages.

One other question to the table would have become slower: what you wrote in one single topic. The database would have chosen the new register there too, although the one for the topic is better. That question stays on its old way, and a test makes sure of it.

To undo it, revert the change and drop the index in the same step; otherwise the older version finds what you wrote in one topic more slowly.

## The check of the work board brings its own agent program

The project checks its main line every hour on a rented computer. That computer has no agent program installed, because the tests are not supposed to need one.

One case needed it after all. It tries out a command, and the command first reads all settings and asks: is there an agent program here? On our own computers there always is. On the rented one there is not, so the case stopped with an error that has nothing to do with what it checks.

Now the case brings a small program of its own, in the folder it makes for itself and removes afterwards. The program is never started. It only has to be there, so that the command goes on to the part that the case wants to see.

Everything the case checked before, it still checks. Nothing changes in the product.

To undo the change, revert it.
