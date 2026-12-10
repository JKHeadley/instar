# Main gets back to work as soon as its fix lands, in plain words

When Instar's main branch breaks, the test line holds every other change until main is green. On 9 December main was red for three hours, and one of those hours came after the fix had already merged: the line waited about 50 minutes for a full test of main, then re-tested PRs that the break had never touched, and left one fix stuck because it had been tested against an older main.

Now: when main's new commit is exactly the tree a fix was fully tested on, the hold lifts at once while the full test of main still runs (if that fails, the hold comes back). When main is green, only the PRs that failed against the broken main are tested again, once. A fix that was tested against an older main is tested again against the current one automatically.

Undoing the commit restores the old behaviour. Nothing is deleted.
