# Six test files start linked stand-ins instead of new script files

Before a Mac starts a program file for the first time, it asks Apple over the internet whether anything bad is known about it. That is a good protection. It takes a tenth of a second or more, and the whole machine has one queue for these questions.

Our tests often need a stand-in for a real program, for example a fake terminal program that only writes down what it was asked. Many tests write such a stand-in as a small new file for every single case. Each of these files is new to the Mac, so each one leads to a question. In a full run there are more than a hundred in a minute, and when the answers are slow the whole run gets longer.

There is a helper for this already. It makes one common script, and every stand-in is only another name for that same file. What the stand-in should do lies beside it as plain text. The Mac asks once and then knows the file.

Six more test files use this helper now. They test the same things as before, with the same cases. Nothing in the program changes.

In a trial, twelve new files led to twelve questions, and twelve stand-ins made with the helper led to one.
