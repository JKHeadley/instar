# A stop in Slack ends only the conversation it was written in

## What Changed

A stop written in a Slack conversation ends the work of that conversation only. Your other conversations, in Slack, in Telegram and in the app, go on. The answer says whether something was ended, could not be ended, or was not running.

## What to Tell Your User

Nothing to do. To stop several Slack conversations, write the stop in each of them.

## Summary of New Capabilities

None. This is a correction.

## Evidence

No live case is counted: the fault was read in the code. After the installation the first real Slack stop is read once in the saved record: one entry for that conversation, and the sessions of the other conversations go on. The test takes the Slack handler and the wiring for the phone app out of the real server files and runs them over an invented folder with the real stop record, held messages, setups, run files and minute check. For each of the two ways in it is shown that a stop in a channel or in a thread ends only that session, that the others go on, that the stop is recorded for that conversation, that its messages are dropped and those of others stay, and that the minute check starts nothing again after a restart until the person writes. One more case shows the same for a stop in the app; it passes on the old code too and only guards what is there, and the minute check does not list app conversations today, so the case puts one in its table. Slack itself is a stand-in; nothing was sent.
