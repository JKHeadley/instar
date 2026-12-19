# A Test That Kept Failing Without Saying Why Now Says Why, and No Longer Trips on Its Neighbours

**Change class:** capability — ladder: not applicable: no config flag, the reaper generated-files integration test names its checkouts uniquely per run and prints each unexpected reaper error

## What this is

One test checks that the agent's clean-up of old work folders removes a finished folder and saves the files worth keeping. Five times since late November it failed on machines where nothing related had changed. Each time, the failure said only "there was one error", without saying what the error was.

Today's failure on the M5 showed the cause. The clean-up refuses to touch a folder while any running program names it, and it recognises a folder by the end of its path. The test called its folders by fixed names such as "merged". So another program on the machine that named a different folder with the same ending looked like it was using the test's folder, and the clean-up kept it.

## What changes

- Each of the test's three folders now gets a name unique to that run, so another program can no longer look like it is using them.
- The test still requires that the clean-up reports no errors at all. When it does report one, the failure message now shows what that error said.

Nothing about what is tested changes, and nothing is made easier to pass. The real check for running programs stays on.

## How to undo it

Revert the change.

## Seen before

- **Searched:** this test's past failures.
- **Found:** five, each hiding the error; the M5 read of the newest one gave the cause.
- **Differs:** the names no longer collide, and any later failure will show its error.
