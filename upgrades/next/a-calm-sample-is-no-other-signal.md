# A test machine that has just calmed down gets the next change at once

## What Changed

After a landing, a test machine whose newest load sample is calm again gets the next change at once, also while its report still reads saturated from the run that just ended.

## What to Tell Your User

Finished changes can reach your agent a little sooner.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation, the time from a landing to the start of the next run is read over 30 landings, together with the lines that say that nothing was offered. Expected is no such line with an empty signal list. The cases run the real service with a preferred test machine and a change that lands. With a report that still shows the run, and with a report whose newest sample is calm, the next change goes out right behind the landing. With an impaired machine, a slow server, short memory or signals that cannot be read nothing goes out, and the record names the signals.
