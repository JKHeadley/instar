# A server start no longer waits three seconds for the other machines

## What Changed

The start asks the other machines as before and goes on after at most a quarter of a second. The question runs on beside it. When the answers are there, they are judged by the same rules, and only then may the exchange of a machine identity begin. Until then it stays closed, as it did after the three seconds.

## What to Tell Your User

The server is ready up to almost three seconds sooner after a restart when an agent runs on several machines.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the time between the two log lines around this wait at the first start. One case, red without the change on its assertion: a machine that never answers holds the start for a quarter of a second, and not a moment longer. The clock of the test is moved by hand, so the case itself waits for nothing. The other cases of the file hold as before that a late answer still counts, that an early error stops the start and that a late one is only written down.
