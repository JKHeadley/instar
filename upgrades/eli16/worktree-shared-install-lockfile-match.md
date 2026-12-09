# ELI16 — New work folders get the packages their own branch lists

## The problem in plain words

Every branch of the code has a list of exact package versions it needs (the lockfile). To save time, a new work folder copies the packages already installed in the main folder. But if the new branch's list differs from the main folder's, it ends up with the wrong packages, and tests fail in confusing ways. That happened three times in a week.

## The fix

Before copying, the folder now compares the two lists. If they are identical, it copies as before. If they differ at all, it copies nothing and installs the branch's own packages instead.

## What changed and what didn't

Folders whose lists match are made exactly as before. Only mismatching folders take the slower, correct install. Undoing the change is a plain revert.
