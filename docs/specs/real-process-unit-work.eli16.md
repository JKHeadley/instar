# Faster checks with real processes and keys

Four tests spend much of their time waiting for work they have already done, or waiting for a guess about when another program will finish. A developer should get the same answer sooner. The programs that protect commands, revoke keys, control the background service and decide when an agent can stop are unchanged.

Each command example still runs the shipped guard in its own folder. Independent examples can run together. The two examples that actually wait for a stalled request still run separately. The key tests still create a real recovery key and a different one that should fail. Every case gets its own copies, a new identity and an empty state folder.

The lock race begins when all twenty programs have loaded. The winner stays alive until all the others report their results. In two shutdown cases a separate worker collects the child while the test checks the lock. The test checks the signal that ended the child. Finally, the stop hook must still end a real timed command. The test checks that the background writer is gone and that it never wrote its file.

These changes affect the tests only. There is no setting to change or data to move.
