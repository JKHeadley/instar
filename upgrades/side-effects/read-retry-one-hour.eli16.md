# A finished test waits an hour for GitHub, not ten minutes

Before a change goes live, it is tested as a whole. That takes about twenty minutes. When the test has passed, the program looks at GitHub once more. If GitHub cannot be reached, it keeps the finished test and tries again as soon as GitHub answers.

It kept waiting for ten minutes only. After that, the finished change depended on a regular round that reads the list of all open changes, about nine pages, and does nothing if one page fails twice. On a bad internet line that round often fails.

On 22 December this happened three times. GitHub answered again 12, 20 and 26 minutes after the failure, so each time the wait had ended before it could help. That morning showed both sides: two finished changes met the same bad spell. The one whose ten minutes were still running went live 90 seconds after the line came back. The other one was still waiting then.

The program now waits for up to an hour. That is one number.

## What does not change

Nothing goes live that could not go live before. Each retry reads the newest version of the project afresh and passes every check. There are still at most three retries for each tested version, and at most sixteen changes wait at once.

## What could go wrong

If another change goes live during the longer wait, the retry may find that the finished test no longer counts, and a new test of about twenty minutes starts. That rule is the same as before; with an hour it can apply more often. A restart of the server still ends the waiting, and the change then depends on the regular round.
