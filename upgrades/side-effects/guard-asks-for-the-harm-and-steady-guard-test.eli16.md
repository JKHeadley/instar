# The command guard asks for the harm itself, and its test no longer stops by chance

**Change class:** correction — corrects: observed: on 29 December 2026 the guard for destructive commands was seen to stop folders far below the disk, disk copies into a plain file, notes with database words and a reset in the own clean work copy, and to let one forced removal go on that could reach the whole disk; on 29 and 30 December 2026 the test of the command guard was red by chance in about three of 35 runs, always in the case that hands a very long text to the guard — surface: every session whose shell commands pass the guard and every test run that holds this file

These two small changes are tested together.

The guard that keeps your agent from destructive commands now looks at what a command would do in more of its rules. Notes about a database, a folder deep inside your disk and a fresh start in the own saved work copy of the agent go on. Emptying a folder whose name may be blank, which could have reached the whole disk, is now stopped. You need to do nothing.

One test of the guard for destructive commands stopped now and then although nothing was wrong. It now reads its long text from a file, and it checks the same as before. Nothing changes for you or your agent.

To undo both, revert the change.

## The command guard reads what a command does in its last three rules

An agent types many commands into a computer. A few of them can do great harm. So a guard reads each command first and says no to the dangerous ones.

Some of its rules only looked for words. If a note said how to empty a database, the guard said no, although a note empties nothing. If an agent wanted to start its own work copy afresh, with everything saved, the guard said no too.

Now these rules ask what would really happen. Would the disk be the target? Would a database really get these words? Is this the agent's own copy, and is everything in it saved? If nothing can be lost, the answer is yes.

While testing, we also found a dangerous form that the guard had missed. If a command says "empty the folder with this name" and the name is blank, the computer would empty everything. The guard now says no to that.

When it says no, it also tells the agent what it found, so the agent can do it in a safer way. It never writes the command itself into its record.

To undo the change, revert it.

## A guard test reads its long text from a file

Imagine a letter box with a narrow slot. You push a very long letter through it, page by page. Nearly always it works. But once in many hundred times the letter gets stuck halfway. You stand there holding one end, the person inside waits for the other end, and nobody moves.

One of our tests did just that. It handed a very long text to a small program, and now and then both waited for each other. After thirty seconds the test gave up and said: broken! But nothing was broken. The letter was only stuck in the slot.

Now the test lays the letter on a table and says: here it is, read it. We tried it more than four thousand times, and it did not get stuck once. The letter is the same, and the right answer is the same.

The guard that is being tested was fine all along.

To undo the change, revert it.
