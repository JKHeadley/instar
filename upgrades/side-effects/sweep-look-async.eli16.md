An agent keeps many files: records of its conversations and logs. A program inside its server goes through them again and again and looks for keys and passwords that were written down by accident. To know whether a file is new, it asks the disk for the size and the date of that file.

There are about 29,000 files on one busy computer. Until now the server asked for each one and stood still until the disk had answered, like a waiter who stays in the kitchen until one plate is ready while all the other guests wait. When the disk is busy, one answer can take several thousandths of a second, and in five minutes that added up to more than eight seconds in which nobody got an answer from this agent.

Now the server asks and serves the other guests until the answer comes. The program looks at the same files, in the same order, with the same question. It may need a little longer for one round, but nobody waits for it.

If a file disappears between the listing and the look, it is reported as unreadable, as before, and the other files are still checked.
