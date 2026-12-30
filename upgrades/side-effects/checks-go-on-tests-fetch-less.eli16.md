# A failed background check keeps its next round, and browser tests skip a needless download

**Change class:** correction — corrects: observed: an error in a scheduled task could escape its caller and stop later checks; an installed update could wait for a restart without end, and a report could stay in the outbox after a failed read; and fresh Chrome profiles of the tests fetched a model that no test needs, while the test shared the same line — surface: scheduled tasks of the server, and browser tests on test machines

These two small changes share no file and are tested together.

The server runs many small checks on a clock. If one of them met an error, its next round could be lost, and nobody saw it. Now the error is noted once and the check goes on with its next round.

A browser test starts Chrome with a fresh profile. Chrome then begins to fetch a model that the test never uses. The tests now tell Chrome to leave that out.

To undo both, revert the change.

## A failed background check keeps its next round

A report can arrive just before the server has trouble saving its receipt. While the same server keeps running, it remembers the acceptance and retries the local save. That avoids sending you another copy just because a disk write failed. A restart during that gap can still cause a duplicate.

Other background tasks can run into trouble too. An update might finish installing just as the server has trouble saving its request to restart. After a failed save, the server can try again. A computer checking its memory use starts a fresh observation period if it misses a reading. It needs a complete period of healthy readings before it can say the trial went well.

The server also writes a short explanation in its log. If the same problem keeps happening, it reports the count at ten failures, then a hundred, and so on. That leaves room to see other problems in the log.

To undo the change, revert it.

## Browser tests skip a download that Chrome starts by itself

A browser test starts Chrome with a fresh profile so that it can run independently of the person using the computer. Chrome can start downloading a model in the background as soon as it sees a new profile. A test can finish without ever needing that model.

The test launcher now asks Chrome to skip background networking and the optimization hints that prompt the download. The page under test can still make its own requests. Chrome still uses a temporary profile and the test keychain settings.

The order of the switches matters. When Chrome sees two lists of features to disable, the last list wins. A browser that tests passkeys already has two exclusions to keep it from preparing other pages in advance. The shared test settings copy those exclusions into the last list before adding the new one. The tests check the arguments that actually reach the browser launcher.

This change has no effect on a browser opened for ordinary use. The verifier checks the browser helper before running two jobs together. Until the installed verifier and the tested version agree on the new checksum, jobs can still run one at a time. The shared browser lock and the time it waits are unchanged.

To undo the change, revert it.
