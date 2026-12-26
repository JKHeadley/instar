# A message you had stopped is not taken up again after a restart

## What Changed

After a stop, a restart of the server no longer brings the stopped message back. This holds for messages from Telegram.

## What to Tell Your User

If you stop a conversation, the message it was working on is not taken up again. To go on, write there again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

No live case is counted: the fault was read in the code. After the installation the log line for a closed message is read once after a stop and a restart in a test conversation. With the real ledger and the real record of stops in a temporary folder: an older message is closed once after both were opened anew, as after a restart, and a second pass finds nothing left to do. A stop at the very same moment counts, and so does a stop of everything. If the record cannot be read, the message is held without using up a try and is put in again once the record can be read. Two controls pass with and without the change: a message received right after the stop, and one in a conversation while only another one was stopped, are put in again.
