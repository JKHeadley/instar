# A disk shortage is told once at each step, and long waits stand in the log

**Change class:** correction — corrects: observed: one shortage of disk space was told again and again for days, and a failed project check could wait a day without a log entry — surface: the notices about disk space and the automatic retries of project checks and session moves

These two small changes share no file and are tested together.

The agent watches the free space on each computer and says when it runs low. It said so too often, and once it claimed that uploads are refused when they were not. Now one shortage is told when it begins, when it gets serious, when the disk is full and when it has been over for a day. The cleaning goes on as before.

When a project check could not run, the server could stay quiet for a day, and nobody could see when it would try again. Now the log names the step and the time, and the wait is at most four hours. A session that could not be moved gets such a line too.

To undo both, revert the change.

## A full disk is told at the start, when it gets worse, and at the end, not again and again

Your agent watches how much space is free on each of its computers and clears what is safe to clear. When space runs low it tells you.

It told you too often. As long as the disk stayed low, each round of cleaning could bring the next notice, with nothing new in it. And one sentence was wrong: it could say that uploads are refused when there was still plenty of room, because it went by a forecast.

From now on one shortage is told step by step: when it begins, once when it gets serious, once when the disk is full, and once when it has been over for a day. If the disk goes up and down around the limit, that is one shortage and not several. Only if things were better for at least a day and then get as bad again are you told again. The cleaning goes on as before, with the same limits and at the same times. The sentence about uploads appears only when less than five percent is free.

What you give up: there is no daily reminder. A disk that stays full is said once. You can ask your agent at any time how much space is free.

To undo the change, revert it.

## Explain long waits before another attempt

Suppose a project is waiting for a check and the service that supplies the answer is unavailable. The server records that it could not run the check. Until now it could then stay quiet for a day. Someone reading the log had no way to tell when the next attempt would be allowed.

The log now gives the project step and the time when the wait ends. For a conversation identified by a contact address, the line gives only the step. The first wait lasts half an hour. Later waits last one hour, two hours and then four hours. A later check can run when its other requirements are met. A check with no reader does not promise a retry.

If a session cannot move, a wait of at least half an hour also gets a line with the session name and the time. After five failed moves, the normal full day of rest still protects the session from being moved repeatedly. Any hold you configured still applies.

The server writes each line once when the wait starts. Looking again during the wait adds no more messages. You do not need to change a setting.

To undo the change, revert it.
