<!-- bump: patch -->
## What Changed
When sending a Telegram message fails for an unexpected reason, the server now writes to its log which step failed and what kind of error it was, before holding the message. Before, this one catch-all path held the message and threw the error away, so a reply with an unknown outcome left no trace of why. The line holds only fixed labels, never the error's own text, so no message content can reach the log. What happens to the message is unchanged.

## What to Tell Your User
Nothing changes for you. When a message of mine can't be confirmed as sent, I can now see why and tell you.

## Summary of New Capabilities
No new capability. One added log line on an existing hold.

## Evidence
On 12 Dec 2026 a Chief of Staff message to the operator at 12:45 PT ended as an unknown outcome with no log line at all; this catch-all was the only path that could produce it. Unit tests cover the line on a forced failure carrying private text and on a thrown non-error value, with the hold unchanged and no private text in the log.
