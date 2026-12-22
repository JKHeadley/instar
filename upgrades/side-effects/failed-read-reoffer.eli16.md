# A failed read no longer leaves a passed change waiting

## What happened

When a change passes its full test run, the test line hands it to the merge step. The merge step asks a few questions first: is the server there, is this still the same change, what does its test record say? If one of those questions gets no answer, it refuses to merge, which is right: it must not merge blind.

But that refusal was treated as if the record had been read and found bad. Nobody offered the change again until a slow, separate check came round. On 21 December, #4925 passed and then waited nine and a half minutes, while main stood ready and other work queued behind it. The same thing happened to two other changes in the three days before.

There was a second problem behind the first. Every refusal counted as one of a change's three merge attempts. Three failed reads during one short outage would have given up on a change whose tests had passed, until somebody pushed a new version of it.

## What changes

When every reason for the refusal is a failed read, the test line offers the change again, usually within a minute, and at most three times. That is the allowance it already had for other failed reads. The first four failed reads on one version of a change no longer count as merge attempts. After that they do, so a read that keeps failing still ends in the same alert as before.

## What does not change

Each new offer repeats every check from the start. A record that was read and is bad, a missing record, a refusal with any other reason, and a clear answer such as "not allowed" are all refused as before and are not offered again.

## Who sees it

Nobody directly. Passed changes land sooner when a read fails at the wrong moment.
