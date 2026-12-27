# A report that was only filed no longer reads as sent

## What Changed

`telegram-reply.sh` prints "FILED, NOT DELIVERED" when the server kept an automated report in the notification feed. Before, it printed "Sent". The script ends with 0 as before.

## What to Tell Your User

When one of my automated reports goes to the notification feed instead of the chat, I now know it and say so.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One case in the existing test of this script runs the real script against the answer the server gives for a filed report: it ends with 0, says "FILED, NOT DELIVERED" and does not say "Sent". On the old code exactly this case fails. The cases beside it show that a real sending still reads as sent.
