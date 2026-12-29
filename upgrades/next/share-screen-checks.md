# Share routine screen checks across running sessions

## What Changed

Seven routine checks can use one grouped read. A possible intervention still needs direct confirmation.

## What to Tell Your User

Routine monitoring can now check several sessions together. You do not need to change any settings.

## Summary of New Capabilities

The server supplies "observeScreens" to the existing monitors. No new prompt or notification appears.

## Evidence

In two ten-minute comparisons of the grouped reader before the final direct-read timing adjustment with 58 simulated sleeping sessions on Linux, the server started tmux about 22 times per second before this change and roughly 6 to 7 times per second after it. The new rates differed by more than ten percent. The trial does not give a precise rate for a working server. The tests cover expired samples, missing screens and direct confirmation before action.
