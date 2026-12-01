# An expired login now says so, instead of looking like a turn limit

## What this is about

The Instar server runs small checks of its own with Claude: one looks at a session's screen to see whether it is stuck on a question, another decides whether an agent stopped work too early. Each check starts the Claude command-line tool with the server's own login. If that login stops working, every check fails, and each one quietly falls back to a weaker behaviour. The screen check uses simple patterns only. The stop check lets every stop through.

On 29 November 2026 that happened on one of the Macs for about a day. The default Claude login on that machine had reached its hard time limit and could not be renewed. Nobody was told. The only trace was a statistic that said the checks were failing because they "ran out of turns", which sent the first look in the wrong direction.

## Why the label was wrong

When the Claude tool fails, the error message repeats the full command it was started with. Every one of these checks starts it with the setting "--max-turns 1". The code that names the cause of a failure saw "max-turns" in that repeated command and named every failure a turn limit, whatever really happened. Separately, the code that reads the tool's own answer only recognised two sign-in failures, a rejected key and "not logged in", and did not recognise "this login reached its time limit and cannot be renewed".

## What changes

1. The cause-naming code ignores the repeated "--max-turns" setting. A real turn limit, which the tool reports in its own words, is still named a turn limit.
2. The answer reader recognises an expired login, and the cause becomes "auth-expired".
3. A new watcher, InternalCallLoginHealth, listens to every one of these calls. The first time a call finds its login expired, signed out, rejected or not logged in, the watcher raises one notice through the server's existing degradation reporter, which already reaches the operator. The notice names the machine and the login. It does not repeat for every failed call. The next successful call closes the episode, and a login still broken a day later gets one reminder.

## What stays the same

Agents that use a configured sign-in key already have their own watcher, and this one stays quiet on them. The two probes that test logins and keys read an expired login exactly as before, so no subscription account or key changes state because of this change. Nothing is blocked, retried or switched: the watcher only tells.

## What a reader needs to decide

Nothing is reserved to the operator here. It is a small, fully reversible change: reverting it brings back the old label and removes the notice. The open question for the subscription pool's own work is whether an expired pool login should also count as "refused" for that pool account. That belongs to the Subscription Management spec, which will raise its signed-out state through this same watcher.
