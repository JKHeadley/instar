# A stop given in Telegram still counts after the server was restarted

## What Changed

When you stop a conversation in Telegram, it stays stopped, also if the server is restarted afterwards. It goes on when you write there again. In the app and in Slack a stop holds until the next restart of the server, as before.

## What to Tell Your User

Nothing to do. To let a stopped conversation go on, write there. A project can also be resumed or reopened with its button.

## Summary of New Capabilities

None. This is a correction.

## Evidence

No live case is counted: the fault was read in the code. After the installation the saved record is read once after the next restart, and a stopped Telegram conversation must have no new start before the person writes there. The test takes the wiring out of the real server file, runs it twice over one folder with an emptied memory, as a restart does, and puts five real callers behind it: the start for an overdue order, the restart of a session that died while starting, the Chief of Staff, the watch for a run without a session, and the revival queue. Each has two cases: after a stop and a restart nothing starts until the person writes again, and without a stop the start happens. More cases: a stop of everything; an agent message, a message of the team phone and a forwarded one lift nothing; a message of the person behind many later lines is found; work that began after the stop is not held; an unreadable record is reported once and the memory answers; one server life behaves as before; pause, resume, closing and reopening of a project; an app or Slack conversation, which is held within one server life only; and the route that ends one run, with a Slack key, a zero, a negative number and a number.
