# Three lookups use an index, setup finds a port on a busy machine

**Change class:** correction — corrects: observed: the agent server stood still while it read whole tables for three lookups, and the setup of an agent on a busy machine found no free port — surface: the agent server, the usage and maturation records, and the setup of an agent

These two small changes share no file and are tested together.

To find one row, the server read every message of a conversation, again and again. Now it starts at the newest one and stops at the first that fits, so it stands still less often.

Each agent needs a number of its own on the machine. The setup now looks for a free one by itself and does not wait for a tool that can stand still when the machine is busy.

To undo both, revert the change.

## Three lookups of the server no longer read a whole table

The agent server does one thing at a time. When it has to wait for the disk, everybody waits.

Every 30 seconds it asks its own database, for each running Codex session: which log file belongs to this session? To find that one answer, the database read every message ever written in the conversation and sorted them. In a long conversation these are thousands of rows, spread over the whole file. When the disk was quiet this took a few hundredths of a second. When the disk was busy it took up to 2.2 seconds, and the server could do nothing else. In six and a half hours this came to 102 seconds.

Two tidying jobs, for the usage record and for the record of how features mature, had the same fault: they read every row to find the few that are old enough to go.

A database can keep an index, like the one at the back of a book. For the messages there was one already, sorted by a running number, but the question was asked in a different order. Now it is asked in the order of that index: start at the newest message and stop at the first that fits. The two tidying jobs get an index of their own.

In a trial of the first question the old and the new way gave the same answer in all 136 comparisons. The tests ask the database how it finds the answer and fail if it goes back to reading everything. One test starts from a database in an older form and checks that it gets its index when it is opened. Nothing has to be set, and going back to the older version does no harm.

## Setup finds a port also on a very busy machine

Each agent listens on a number of its own on the machine, called a port. When a new agent is set up, the program looks for a number that nobody uses yet.

To be sure, it asked a small program of the system whether somebody listens there. On a very busy machine that small program can stand still for many seconds. The evening before we had decided that a question without an answer does not count as a yes. That was right for one number, but on such a machine every question goes without an answer. So the setup went through the numbers until its time was over and then said that no number is free, although nearly all were.

This was seen on 28 December 2026 in a full test run on a busy machine. Two tests of the installer failed and passed at the second try.

Now the setup no longer asks the small program. It knocks at the number itself, on each address the machine has. If somebody answers, the number is taken and the next one is tried. If nobody is there, the machine says so at once. In a trial this took a thirtieth of a second, also with a small program that needs three and a half seconds.

Both faults are covered by one test: a number that is taken is still passed over, and a free one is found.

Nothing has to be set, and agents that already run keep their number.
