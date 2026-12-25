# Your job priority survives an update, and a stuck backup says why

**Change class:** correction — corrects: observed: reports (889fafc5, dafc9eae) of 23 and 25 December 2026 of a priority set by the owner that the next update replaced by the shipped one; reports (499cb480, dc4ed4b0, e9769955, e4cff0aa) of 18 to 25 December 2026 of a git backup that stood still for a week while the notice advised the command that had just been refused — surface: the priority of a built-in job and the notice about a stuck git backup

These two small changes share no file and are tested together.

If you changed how important a built-in job is, the next update quietly set it back. Your value now stays, just as a changed time already did. Jobs you have not touched follow the new default. If you set a priority before this version, please set it once more.

When the git backup of your agent stands still because its folder is on no branch, the notice now says why git refused to go back: changed files that would be lost, a branch that does not exist, or a branch that is open in another folder. It also names the step that fits. Before, it only repeated a command that had just failed.

To undo both, revert the change.

## A priority the owner set for a built-in job survives an update

Your agent has little jobs that run by themselves, for example cleaning up at night. Each job has a note on how important it is.

You can change this note. Perhaps you say: this job is more important to me than you think.

But at every update the agent took a fresh pile of notes from the box and laid them over the old ones. Your change was gone, and nobody told you.

For the time at which a job runs this was already repaired. The agent remembers what stood in the box last time. If your note says something else, you must have changed it, and it stays.

Now it does the same for how important a job is. If you have not changed anything, you simply get the new note from the box. So you no longer have to look after each update whether your wish is still there.

To undo the change, revert it.

## The notice about a stuck git backup says why

Your agent keeps a diary of its work in a big book with a bookmark. Sometimes the bookmark falls out. Then the agent tries to put it back.

Sometimes that does not work. Until now the agent only said: it did not work, please put the bookmark back. But that was exactly what had just gone wrong! And it said so every day.

Now it says why: there are loose pages that would get lost. Or: this chapter does not exist. Or: somebody else has the book open at this place.

Then your agent knows what has to be done first. It does not pull at the bookmark, so that no page is torn.

The diary matters because it is the second copy of the work: if a machine breaks, everything can be read there again. When it stands still for a week, a week is missing. So it is important that the agent can see quickly what is in the way.

To undo the change, revert it.
