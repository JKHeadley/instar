# Two letters are not yet a call

Change class: correction — corrects: observed: in the first hour after its last correction the command guard refused four commands that only named the letters gh beside a shell substitution and never called GitHub; two of them held the letters as the name of a variable and as a quoted search word — surface: command guard, commands that name gh without calling it

A guard looks at every command of an agent session before it runs. One thing it must prevent: that somebody merges a change whose tests have not passed. The program for that is called `gh`.

A shell can fill in a part of a command only while it runs. The guard cannot see that part beforehand. So when such a part and the program stand in one command, it refuses, unless every call of the program is clearly a plain read.

To find the program, the guard looked for the two letters wherever they stand alone. But they can stand there without being the program. One session had called a variable `GH` and kept the number of a commit in it. Another searched a file for the word "gh". Neither called GitHub, and both were refused.

Now the guard leaves out two such places. The first is a variable with this name, if the same command gives it a plain, visible value first and then only hands it to a reading command or to a named script. The guard then knows what the variable holds, and it is not the program. The second is a search word in quotes behind `grep`, if it holds nothing that a shell would run.

Everything else stays as it was. A variable that is filled in only while the command runs, one that stands where a program is started, and one that holds the program itself are refused. So is every command that names a merge.
