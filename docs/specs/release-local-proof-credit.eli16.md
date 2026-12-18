# A tested change keeps its credit when a release commit lands under it

## What this is

Before a change lands on main, the test machine runs the full test suite on it, merged onto the main it saw then. That run takes a long time. Each time something lands, a release commit follows a few minutes later; it changes only version numbers and release notes. Every change that was tested just before that release is now "behind main", even though the release changed nothing it touches.

There was already a rule for this: if the only difference is exactly the certified release change, the earlier test counts. But the rule read that difference from GitHub's cached merge preview, and after a release commit that preview can stay out of date every time it is read. So on 18 Dec the rule did not fire. Every landing made the runs in flight start over, and on 18 Dec one change (#4750) had to be credited by hand.

## What changes

The test machine now works the difference out itself, from the exact commits, in a private scratch folder it deletes afterwards. It redoes the tested merge, makes the merge on live main, and checks that the difference between the two is exactly the certified release. If it is, the earlier test counts:
- when handing the change over to land;
- when giving main credit after the change lands on top of the release.

If anything cannot be proven, it runs the full test, as before.

## Why it matters

Fewer repeated full runs: a release commit no longer throws away the test of every change waiting behind it.

## How to undo it

Revert the change. Nothing stored needs repair.

## What to decide

Nothing for the owner.
