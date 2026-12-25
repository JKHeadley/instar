# Main and the Change Share One Folder

When a change is tested, the computer also makes a list from the main version of the program: which features are switched off there. Later it compares this list with the one from the change. That tells us whether the change switched something on or off. The step that puts a change into the program needs this answer.

To make the list, the computer set up a whole second copy of the program. It fetched thousands of files, installed all the packages the program needs, read the list in less than a second, and threw everything away. Then it did all of that again for the change itself. The tests had to wait.

But nearly always both need exactly the same packages. Of the last 62 changes only one was different. So one folder is enough. The computer first puts the main version into it, installs the packages and reads the list. Then it swaps the program files for those of the change. The packages stay.

One rule was important and stays: main is looked at before anything from the change is allowed to run. So a change cannot influence the list of main.

If the packages differ, or if something goes wrong on the short way, the computer takes the long way as before. It writes into its log which way it took. The result is the same on both ways; only the waiting is shorter.
