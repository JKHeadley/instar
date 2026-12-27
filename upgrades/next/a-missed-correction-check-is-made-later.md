# A message whose correction check was cut off is read later

## What Changed

If the check for corrections gives up on time or the server stops in the middle, the message is read later: after the next start, or after the next message that was read.

## What to Tell Your User

A correction does not have to be written again only because the check was cut off. This counts for messages of the last two days.

## Summary of New Capabilities

None. This corrects missed checks.

## Evidence

The cases use invented messages and a temporary store. A message whose check gave up on time is read once after a restart, together with the answer that stood before it then. A message without any line in the log is found too. Messages of other people, forwarded ones and older ones are not read. After three failed tries there is no fourth, and the daily limit holds.
