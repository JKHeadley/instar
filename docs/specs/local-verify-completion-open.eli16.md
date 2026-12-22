# When a finished check has to wait for GitHub

Imagine a computer has spent twenty minutes testing a change. The tests finish, but before using the answer a second computer asks GitHub whether the change is still open. An older version gave up after six seconds and had to ask again 29 times for one change. The current version waits up to 30 seconds, which can delay its other checks.

The new approach gives GitHub up to 45 seconds to answer that final question. The coordinator can check other work after six seconds. Only the original check can use the reply. If the reply arrives too late, the coordinator ignores it and can ask again on a fresh check.

An answer that the change is open is just one piece of evidence. The coordinator still checks which computer did the work, what files it tested and whether it still owns that assignment. If the change moved or a different computer took responsibility while the request was in flight, the old answer cannot count. Another computer can resume checking after a restart using the recorded assignment.

There is nothing to turn on. The change helps only when the connection answers within the longer limit. It cannot make an unavailable service respond.
