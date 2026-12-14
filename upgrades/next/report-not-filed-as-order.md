<!-- bump: patch -->
## What Changed

A message between two sessions that mentions a time is no longer filed as an order on the receiver when it is a report: when the sender marks it `"report": true`, when the dated sentence is the sender's own promise ("I'll have it to Turns by 17:45"), or when it quotes a deadline someone else set ("the Chief ruled ... by 17:15") without asking the receiver. A plain ask with a time is still recorded as an unconfirmed order. The reply hint under every message between sessions now mentions the flag.

## What to Tell Your User

- **Fewer false reminders between my sessions**: "When my sessions report to each other, a time in the report is no longer mistaken for a task the other session owes, so the list of late work only shows real work."

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| Mark a session-to-session message as a report | `POST /messages/send` with `"report": true` |

## Evidence

On 13 Dec 2026 several reports that quoted a time were recorded as orders and had to be dismissed by hand. Unit and route tests cover each excluded shape and confirm a plain ask is still recorded.
