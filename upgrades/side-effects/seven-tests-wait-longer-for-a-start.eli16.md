# Seven tests that gave up too early

**Change class:** no-behaviour-change — tests only: fixed time limits in seven test files become the shared ones that are three times as long, or a larger one of them; no product file is changed

These two changes give seven test files more time for the small program each of them starts. They failed in one night while the test computer was very busy, and nothing wrong was found in the product. The two changes share no file and are tested together.

## Three more test files give a started program more time

Some of our tests start a small program and wait a fixed time for its answer. If the answer does not come in time, the test says "broken".

On a very busy computer the answer sometimes comes late although nothing is broken. In the night of 24 December this happened to three of our test files, twice each. One waits ten seconds for a script that sends a reply. One waits twenty seconds for a small helper to finish writing. The third checks that a safety guard answers quickly even when the service it asks hangs; it was one second too slow.

Each time a check that takes most of an hour was lost or had to be repeated.

There is already a helper for this, and other tests use it. It gives three times as long, never less than before. In the third file the guard may be later than before, but the hanging service now hangs longer too, so a guard that simply waited for it would still be caught.

A program that really hangs still fails the test, a little later.

## Four test files wait longer for the program they start

Some of our tests start a small program and wait a fixed time for it. If it does not answer in time, the test says "broken".

On a very busy computer the program sometimes starts late although nothing is broken. In the night of 24 December this happened to four of our test files, in two checks that each take most of an hour. Both checks counted as failed and had to be done again.

One test waits for a server to start and gave it ten seconds. Two wait for small scripts that run beside our agents, eight and ten seconds. The fourth asks our safety guard whether a command is allowed and gave it fifteen seconds.

There is already a helper for this, and other tests use it. It gives three times as long, never less than before. All four now wait between twenty-four and thirty seconds, which is what similar tests already do.

A program that really hangs still fails the test, a little later.
