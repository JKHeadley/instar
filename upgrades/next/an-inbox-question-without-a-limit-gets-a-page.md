# Asking for messages without a limit no longer reads the whole store

## What Changed

A question for messages without a limit is answered with the newest 200 and a note whether there is more.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Four freezes of 2.1 to 2.5 seconds in the hour from 09:05 to 10:05 Pacific on 25 December 2026, each beside such a question. The gain is counted after the installation; reading the newest page still looks at the date of every file. The cases ask a real server over HTTP with 201 stored messages: the newest 200 come with the note that there is more, the offset reaches the last one, and with exactly 200 the note says there is none. The outbox with a limit of two gives the two newest, whatever the order of the folder. An old unread message is still found behind more than 200 read ones, and the inner question without a limit still gives everything. Without the repair six cases fail, five over HTTP and one of the store; the last two cases named here pass on the old code too, because the inbox could already do that.
