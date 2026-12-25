# A Finished Test Run Clears Its Folders Together

When our test computer has finished testing a change, it has a folder with more than fifty thousand small files left over, and a few more folders with temporary things. Before it can begin with the next change, it throws them away.

Until now it did this one folder after the other. For the biggest one it also used a careful helper: that helper first looks through the entire folder to see whether somebody changed something in it, and only then throws it away. But nobody needs what is in it. And if the helper said no, the computer threw the folder away anyway. So the looking was for nothing.

Now the computer throws all folders away at the same time, without looking through the big one first. Afterwards it still calls the helper, because the helper also keeps a list of folders and has to cross this one off. If throwing it away did not work, the helper does the whole job as before, and the reason is written down.

We tried both ways on equal copies on another, busy computer: 5.8 and 7.4 seconds before, 3.5 and 4.5 after. On the test computer we expect about four seconds less for each run. That sounds small, but it happens more than a hundred times a day.

If a test run fails, nothing is thrown away that was kept until now. The folder stays, so that somebody can look for the cause.
