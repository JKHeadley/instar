# The stand-in for curl reads its input, as the real curl does

The agent sends its answers to Slack and other places with small scripts. A script hands the message to a program called curl, and it hands over the password separately, through a kind of pipe, so that nobody can see it in the list of running programs.

The tests of these scripts must not send anything. They put a small stand-in in the place of curl that only writes down what it was given and answers "sent". Three of these stand-ins never looked into the pipe. Usually that did not matter: the script had written the password before the stand-in was finished.

On a busy machine it can be the other way round. The stand-in is finished, the pipe is closed, and only then does the script write. The script notices the broken pipe and rightly says that it does not know whether the message arrived. The test expected "sent" and failed, although nothing was wrong.

The real curl always reads the pipe. Now the stand-ins do the same, with one line each. The scripts themselves do not change.

This was tried with a script that was made to write late on purpose: before, 11 of 33 cases failed in one trial and 8 in another; now all 33 pass.
