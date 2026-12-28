# A test hands git a large input as a file

One test checks that the program refuses to judge a change with too many files. For that it builds an invented repository with 2,001 new files. The list of these files is about 80 thousand bytes long, and the test pushed it to git through a pipe.

A pipe can hold only a limited amount at a time, on a Mac probably 64 KB. A larger input has to be handed over in several steps, and the program that sends it stands still until git has taken it all. Very rarely this goes wrong: both sides wait, and nothing happens until the limit of 30 seconds is over. Then the test is red, although nothing is wrong with the program.

That was seen on 19, 22 and 27 December 2026. In a trial without any of our own code it happened once or twice in about 2,000 calls with large inputs, and never in 2,157 calls with a smaller one.

Now the test writes the list into a file, and git reads the file. Nothing has to be handed over in steps any more. The list is the same, so the test checks what it checked before. The program itself does not change.