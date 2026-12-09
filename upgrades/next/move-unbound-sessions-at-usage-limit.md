<!-- bump: patch -->
## What Changed
A working session that is not tied to any Telegram topic or Slack channel (one started as a plain terminal session) could not be moved to another subscription account. When its account reached the usage limit, the move was refused and the session sat stopped until someone restarted it by hand. Now an account move restarts such a session under the same name, in the same folder, on the same model, and reopens the same conversation under the account that has room. The move is refused, and nothing is stopped, when the session has no recorded conversation to reopen, when that conversation cannot be copied to the new account, , when the session is a scheduled job run, or when a person talks to it over WhatsApp, iMessage or the app (those are not moved yet).

## What to Tell Your User
Background work sessions that are not attached to a chat now carry on by themselves when their account runs out of usage, the same way your chat conversations already do. You do not need to do anything.

## Summary of New Capabilities
Account moves (the automatic one at a usage limit and the manual one) now cover Claude sessions that have no chat attached.

## Evidence
8 Dec 2026, about 22:22 PT: the manual move of a working session with no topic was refused with not_telegram_bound; two other such sessions had stopped at the usage limit at 22:11 and 22:14 and stayed down until restarted by hand. Unit tests: an unbound session is moved and keeps its name and conversation; sessions with nothing to resume, an unplaceable conversation, a job run, a confined tool list, another engine or a WhatsApp, iMessage or app conversation are refused with the reason and are not stopped; a plain refresh still refuses.
