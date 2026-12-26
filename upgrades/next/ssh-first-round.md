# The start of the server no longer waits for the first SSH round

## What Changed

At its start the server checks the SSH way to each of its other machines, one machine after the other. The start waited until that round was through. With a busy or silent machine this took many seconds, and messages waited during that time. The round now runs beside the start. It repeats every minute as before.

## What to Tell Your User

After an update or a restart I am back sooner, also when one of your other computers is busy or switched off.

## Summary of New Capabilities

None. A round that fails is now written into `logs/mutual-ssh.jsonl` as `round-failed`.

## Evidence

In seven starts of one server the wait at this place was 2, 1.5, 11, 5.5, 25, 16 and 18 seconds. The end of the round and the next step of the start lie 10 milliseconds apart in the log. A test has a machine that never answers: the start used to wait for it and now it does not.
