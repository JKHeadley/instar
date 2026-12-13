<!-- bump: patch -->
## What Changed
Promise follow-through and claim checks: two fixes. When a promise's session has died but is still attached to its conversation, promise escalation now treats the session as gone, so the promise is followed up instead of quietly stalling. Real session revivals are capped at six a day across all promises, so a mass shutdown cannot turn into a burst of new sessions. Separately, the completion-claim check keeps sampling a share of replies until it is actually allowed to act, instead of checking every reply as soon as its practice mode is switched off.

## What to Tell Your User
Nothing to do. If a session that promised you something stops, it is noticed sooner, a mass of stopped sessions cannot all restart at once, and you still get an honest status when one is held.
