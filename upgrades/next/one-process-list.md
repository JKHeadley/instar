# The server reads the list of processes once instead of twice

## What Changed

To see whether a session is working, the server reads the list of all running programs. It did so twice in a row: once with the processor time of each program and once without. The server stood still during each read. Now it reads the list once, with the time. A question that needs no time gets the same rows without it. A read is remembered for two seconds, as before.

## What to Tell Your User

With many sessions open, I stand still a little less often.

## Summary of New Capabilities

None. The same answers with fewer blocking reads.

## Evidence

In the server's own record of blocking calls, each read took about 0.2 seconds, and 0.3 under full load. Read directly, the list with the time took 115 ms and without it 109 ms. On a real list every row had its time removed correctly, in under 4 ms; a test repeats this on the machine it runs on. The new tests are red without the change. Not yet observed on a running server.
