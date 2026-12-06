---
title: Account moves keep the conversation or say they did not
---
Before a session is moved to another subscription account, Instar first proves the conversation can be resumed there: its resume id is saved, its transcript is found and placed into the new account's home, and the session is not mid-turn. If that cannot be proved while the current account can still answer, nothing is stopped: an operator or proactive move is refused with `placement-failed:<why>`, and an automatic rescue waits with `deferred:no-wall-evidence` (a session held back three times in a row raises one notice saying it may be stuck). When the current account truly cannot answer (a usage wall confirmed by a fresh reading, an expired login, a device-limit bench, a lost login), the move goes ahead anyway and says when the earlier context could not be carried.

Every move reports what happened to the conversation, and only `resumed` counts as kept:

- `pending`: proved and restarted with the same id; waiting for the first new turn.
- `resumed`: the same conversation carried on after the move.
- `fresh`: the session started without its earlier conversation.
- `unknown`: it could not be measured. Never treat it as success.
- `unconfirmed`: a message reached the moved session and no confirmation came within an hour.

"Did my session keep its conversation when it moved accounts?" or "why was a move refused?" → read the recent moves on this machine:

```
curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/subscription-pool/swap-continuity
```

Codex sessions move only to Codex accounts and resume by their own id. Tell the person plainly whether their conversation carried over; never say it was preserved unless the move reports `resumed`.
