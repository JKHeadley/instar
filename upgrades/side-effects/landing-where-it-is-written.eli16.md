# The merge check starts where a merge is written

Change class: correction — corrects: observed: in the first two hours after its last correction the command guard refused 15 commands under its merge rule; 14 of them only read, or wrote a note or a message, and the last is unexplained; none was a known merge — surface: command guard, the check of a merge

A guard looks at every command of an agent session before it runs. One thing it must prevent: that somebody merges a change whose tests have not passed. The program for that is called `gh`.

Until now the guard asked the question from the wrong end. Every command that named `gh` beside certain other words was refused, unless it was proven harmless. So lists of harmless forms were added, one after the other. The next harmless form was refused again: a look at the time of a merge, a comment, a note about the guard itself.

Now the guard first asks: is a merge written here? That is so if the action is "merge". It is also so if the action is filled in only while the command runs, or if a shell is given a text that nobody can read beforehand. The same goes for the two ways to merge through the web interface of GitHub. Then the whole old check runs, exactly as strict as before. If no merge is written, the command goes on. Other checks still apply, including the checks on writes that can change the main branch or its protection.

The guard reads every command twice, once as a shell reads it and once as a list of words in a small script. So it finds a merge in Python or Node too. A text that only fills a note file counts as text, as long as nothing in the same command runs that file.

Comments, labels and closing a pull request pass.

While this was tried out, several ways were found to write a merge that the old check did not see. They are refused now.
