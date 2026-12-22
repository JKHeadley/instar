# A short internet dropout no longer costs a finished test run

Before a change goes live, it is tested as a whole. That takes about twenty minutes. When the test has passed, the program looks at GitHub once more to see whether anything else went live in the meantime, and whether that matters.

If GitHub could not be reached for that last look, the program behaved as if the answer had been "yes, it matters". The finished test was declared out of date. This happened three times on 21 and 22 December, twice within 35 minutes on a morning with a bad internet line. Two of the changes went live 10 and 19 minutes late.

Now "I could not look" is its own answer. The finished test is kept, and the program tries again for up to ten minutes. It already did exactly this in one case, when the newest version of the project itself could not be read. The same treatment now covers the other things it reads at that moment: the release that went live in between, the lists of changed files, and the state of the change itself.

## What does not change

Nothing goes live that could not go live before. When the look succeeds and shows a real conflict, the test is still repeated. A list of files that is too long to be complete still counts as a conflict.

## What could go wrong

If GitHub cannot be read for the whole ten minutes, the finished test waits for the regular round that looks for finished changes every ten minutes. Until now a new test was asked for at once. That request needs the same line, and in both cases of 22 December it failed as well.
