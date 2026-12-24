# Ten second chances instead of six

Before a change goes live, thousands of small tests run. On a busy computer a few of them are too slow and fail, although nothing is broken. So a failed test file may run once more, alone. If it passes alone, it counts as passed. If something is really broken, it fails again.

There was a limit: six such second chances for one whole check. And if a group of tests needed more chances than were left, it got none at all.

On 23 December seven files were too slow. Three got their second chance and passed. The other four needed four chances, and only three were left. So none of the four was tried again, and a check of 48 minutes was thrown away.

Now there are ten. Not twelve, because the note that is kept about each check has room for ten names, and a longer list would lose some of them.

A second limit of six was hidden in the program that reads those notes. It is gone, or it would have thrown out a note with seven names.

A real fault is still caught: it fails alone too.
