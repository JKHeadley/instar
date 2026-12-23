# Two tests that stopped a slow script too early

Some of our tests start a small script, wait for it to finish and look at what it did. They also set a time limit, so that a script that never ends cannot hold up everything else.

Two of these limits look too short for a busy computer. One test gave the script that sends chat replies ten seconds. The other gave the script that checks risky commands fifteen. When many tests ran at once, both tests sometimes failed, and passed when they ran again alone. For the first test the record says that its limit stopped the script. For the second it only says that no result came back, so there we conclude it.

That costs more than one repeat. When the check of our main code needs a second try for the same test twice in a day, its result is not reused, and the next change has to run a full check of its own, which takes about 50 minutes.

Both scripts now get up to a minute, as long as the test as a whole stays within its own limit. A script that really hangs is still caught, only later. The second test also says plainly when the time limit was the reason, which it did not do before.

Nothing in the product changes.
